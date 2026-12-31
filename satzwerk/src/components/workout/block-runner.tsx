import { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ExerciseRow } from '@/db/schema';
import { blockRounds, blockSteps, describeResult, describeTimer, setsFromSteps, stepStateAt } from '@/domain/block';
import { formatDuration, formatWeight, type Unit } from '@/domain/units';
import type { BlockResult, BlockTimer, DraftExercise, WorkoutBlock } from '@/domain/workout';
import { useKeepScreenOn } from '@/hooks/use-keep-screen-on';
import { confirmAction } from '@/lib/confirm';
import { buzz } from '@/lib/rest-alerts';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { AppText, Button, Card, Stepper, TextField } from '../ui';
import { describeTarget } from './block-card';
import { useNow } from './rest-bar';

/** 3-2-1 vor dem Start. */
const LEAD = 3;

type Props = {
  block: WorkoutBlock;
  exercises: DraftExercise[];
  infoOf: (exerciseId: string) => ExerciseRow | undefined;
  unit: Unit;
  onClose: () => void;
  /** `sets` = erledigte Sätze je Übung; bei AMRAP null (dort zählen die Runden). */
  onFinish: (result: BlockResult, sets: number[] | null) => void;
};

/** Zeitstempel-basierte Uhr mit Pause; läuft im Hintergrund richtig weiter. */
function useStopwatch() {
  const now = useNow(200);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [base, setBase] = useState(0);
  const elapsed = base + (startedAt === null ? 0 : Math.max(0, now - startedAt) / 1000);
  return {
    elapsed,
    running: startedAt !== null,
    started: startedAt !== null || base > 0,
    start: () => setStartedAt(Date.now()),
    pause: () => {
      setBase(elapsed);
      setStartedAt(null);
    },
  };
}

/** Vollbild-Ablauf für einen Block mit mehreren Übungen. */
export function BlockRunner({ block, exercises: initial, infoOf, unit, onClose, onFinish }: Props) {
  useKeepScreenOn();
  const c = useColors();
  // Stand beim Öffnen: Das Eintragen am Ende soll den Ablauf nicht verändern.
  const [exercises] = useState(initial);
  const timer: BlockTimer = block.timer ?? { mode: 'guided' };
  const [steps] = useState(() => blockSteps(timer, exercises));
  const watch = useStopwatch();
  const t = Math.max(0, watch.elapsed - LEAD);
  const countdown = watch.running ? Math.ceil(LEAD - watch.elapsed) : 0;

  const [rounds, setRounds] = useState(0);
  const [extra, setExtra] = useState('');
  /** Geführt: aktueller Schritt und Uhrstand bei seinem Beginn. */
  const [guided, setGuided] = useState({ index: 0, since: 0 });
  /** Vorzeitig oder per Knopf beendet, mit der gestoppten Zeit. */
  const [stopped, setStopped] = useState<number | null>(null);

  const fixed = timer.mode === 'interval' || timer.mode === 'emom';
  const state = stepStateAt(steps, t);
  const amrapLeft = timer.mode === 'amrap' ? timer.minutes * 60 - t : null;
  const target = blockRounds(exercises);
  const step = steps[fixed ? state.index : guided.index];
  const stepLeft = timer.mode === 'guided' && step?.seconds ? Math.max(0, Math.ceil(step.seconds - (t - guided.since))) : null;
  const over =
    stopped !== null ||
    (fixed && state.phase === 'done') ||
    (amrapLeft !== null && amrapLeft <= 0) ||
    (timer.mode === 'guided' && guided.index >= steps.length) ||
    (timer.mode === 'fortime' && rounds >= target);

  // Ein Signal je Ereignis: 3-2-1, Wechsel, Ende.
  const left = countdown > 0 ? countdown : fixed ? state.remaining : (stepLeft ?? (amrapLeft !== null ? Math.ceil(amrapLeft) : 0));
  const capped = timer.mode === 'fortime' && !!timer.capMinutes && t >= timer.capMinutes * 60;
  const phase = over ? 'over' : countdown > 0 ? 'lead' : `${fixed ? `${state.phase}${state.index}` : guided.index}${capped ? '-cap' : ''}`;
  const lastPhase = useRef('lead');
  const lastTick = useRef('');
  useEffect(() => {
    if (!watch.running && !over) return;
    if (phase !== lastPhase.current) {
      lastPhase.current = phase;
      buzz(phase === 'over' ? 'end' : 'phase');
      return;
    }
    const key = `${phase}:${left}`;
    if (!over && left > 0 && left <= 3 && lastTick.current !== key) {
      lastTick.current = key;
      buzz('tick');
    }
  }, [watch.running, over, phase, left]);

  // Geführt: Schritte mit Zeitvorgabe schalten von selbst weiter.
  const autoIn = watch.running && !over && timer.mode === 'guided' && step?.seconds ? step.seconds - (t - guided.since) : null;
  const pending = autoIn !== null;
  const deadline = useRef(0);
  useEffect(() => {
    deadline.current = autoIn ?? 0;
  });
  useEffect(() => {
    if (!pending) return;
    const id = setTimeout(() => setGuided((g) => ({ index: g.index + 1, since: g.since + (step?.seconds ?? 0) })), Math.max(0, deadline.current * 1000));
    return () => clearTimeout(id);
  }, [pending, guided.index, step?.seconds]);

  const doneSteps = fixed ? (state.phase === 'done' ? steps.length : state.index + (state.phase === 'rest' ? 1 : 0)) : guided.index;
  const seconds = Math.round(stopped ?? (fixed || amrapLeft !== null ? Math.min(t, (fixed ? totalSeconds(steps) : (timer as { minutes: number }).minutes * 60)) : t));
  // Endet der Ablauf von selbst, die Zeit festhalten.
  const [finalSeconds, setFinalSeconds] = useState<number | null>(null);
  if (over && finalSeconds === null) setFinalSeconds(seconds);

  const extraReps = parseInt(extra, 10);
  const result: BlockResult = {
    seconds: finalSeconds ?? seconds,
    rounds: timer.mode === 'amrap' || (timer.mode === 'fortime' && rounds < target) ? rounds : null,
    extraReps: timer.mode === 'amrap' && extraReps > 0 ? extraReps : null,
  };
  const counts =
    timer.mode === 'amrap'
      ? null
      : timer.mode === 'fortime'
        ? exercises.map((e) => Math.min(rounds, e.sets.filter((s) => !s.completed).length))
        : setsFromSteps(steps, doneSteps, exercises.length);
  const nothing = counts ? counts.every((n) => n === 0) : rounds === 0 && !result.extraReps;

  const close = () => (watch.started ? confirmAction('Ablauf abbrechen?', 'Es wird nichts eingetragen.', 'Abbrechen und schließen', onClose) : onClose());
  const nameOf = (e: DraftExercise | undefined) => (e && infoOf(e.exerciseId)?.name) ?? 'Übung';
  const openSet = (e: DraftExercise, round = 1) => e.sets.filter((s) => !s.completed)[round - 1] ?? e.sets.at(-1);
  const detail = (e: DraftExercise, round = 1) => {
    const s = openSet(e, round);
    // Zeitvorgaben zeigt im geführten Ablauf schon die große Uhr.
    return [timer.mode === 'interval' || (timer.mode === 'guided' && s?.duration && !s.reps && !s.distance) ? '' : describeTarget(s, e.exerciseId), s?.weight ? formatWeight(s.weight, unit) : '', e.note].filter(Boolean).join(' · ');
  };
  const currentEx = step && exercises[step.ex];
  const following = steps[(fixed ? state.index : guided.index) + 1];
  const resting = fixed && state.phase === 'rest';
  const headline = resting ? following : step;
  const headEx = headline && exercises[headline.ex];

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg, gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <AppText variant="heading">{block.name}</AppText>
            <AppText variant="caption" muted>
              {describeTimer(block.timer, exercises)}
            </AppText>
          </View>
          <Button title="Schließen" variant="ghost" small onPress={close} />
        </View>

        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: spacing.md }}>
          {over ? (
            <View style={{ gap: spacing.lg }}>
              <AppText variant="title" style={{ textAlign: 'center' }}>
                {nothing && timer.mode !== 'amrap' ? 'Beendet' : 'Geschafft 💪'}
              </AppText>
              <AppText variant="heading" muted style={{ textAlign: 'center' }}>
                {describeResult(result)}
              </AppText>
              {timer.mode === 'amrap' && (
                <Card>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <AppText style={{ flex: 1, fontWeight: '600' }}>Volle Runden</AppText>
                    <Stepper label="Volle Runden" value={rounds} onChange={setRounds} max={99} />
                  </View>
                  <TextField label="Zusätzliche Wdh. der letzten Runde (optional)" keyboardType="number-pad" value={extra} onChangeText={setExtra} />
                </Card>
              )}
            </View>
          ) : countdown > 0 ? (
            <View style={styles.center}>
              <AppText muted variant="heading">
                Gleich geht’s los
              </AppText>
              <AppText style={[styles.big, { color: c.accent }]}>{countdown}</AppText>
              {currentEx && <AppText variant="heading">{nameOf(currentEx)}</AppText>}
            </View>
          ) : (
            <View style={styles.center}>
              {timer.mode === 'fortime' || timer.mode === 'amrap' ? (
                <>
                  <AppText accessibilityLiveRegion="polite" style={[styles.big, { color: capped ? c.danger : c.text }]}>
                    {formatDuration(amrapLeft !== null ? Math.ceil(amrapLeft) : t)}
                  </AppText>
                  <AppText variant="heading" muted>
                    {timer.mode === 'fortime' ? `Runde ${Math.min(rounds + 1, target)} / ${target}` : `${rounds} ${rounds === 1 ? 'Runde' : 'Runden'} geschafft`}
                  </AppText>
                  {capped && <AppText style={{ color: c.danger }}>Zeitlimit erreicht</AppText>}
                  <Card style={{ alignSelf: 'stretch' }}>
                    {exercises.map((e) => (
                      <View key={e.key} style={{ paddingVertical: 4 }}>
                        <AppText variant="heading">{nameOf(e)}</AppText>
                        <AppText muted>{detail(e)}</AppText>
                      </View>
                    ))}
                  </Card>
                </>
              ) : (
                headEx && (
                  <>
                    <AppText variant="heading" style={{ color: resting ? c.success : c.accent, textTransform: 'uppercase', letterSpacing: 2 }}>
                      {resting ? 'Pause' : fixed ? 'Arbeit' : `Schritt ${guided.index + 1} / ${steps.length}`}
                    </AppText>
                    {(fixed || stepLeft !== null) && (
                      <AppText accessibilityLiveRegion="polite" style={[styles.big, { color: c.text }]}>
                        {formatDuration(fixed ? state.remaining : (stepLeft ?? 0))}
                      </AppText>
                    )}
                    <AppText variant="title" style={{ textAlign: 'center' }}>
                      {resting ? `Gleich: ${nameOf(headEx)}` : nameOf(headEx)}
                    </AppText>
                    <AppText variant="heading" muted style={{ textAlign: 'center' }}>
                      {detail(headEx, headline.round)}
                    </AppText>
                    {fixed && (
                      <AppText muted>
                        {exercises.length > 1 ? `Runde ${headline.round} · ` : ''}
                        {timer.mode === 'emom' ? 'Minute' : 'Intervall'} {state.index + 1} / {steps.length}
                      </AppText>
                    )}
                    {!resting && !fixed && (
                      <AppText variant="caption" muted style={{ textAlign: 'center', maxWidth: 420 }}>
                        {infoOf(headEx.exerciseId)?.instructions}
                      </AppText>
                    )}
                    {!resting && following && <AppText muted>Danach: {nameOf(exercises[following.ex])}</AppText>}
                  </>
                )
              )}
            </View>
          )}
        </ScrollView>

        {over ? (
          <View style={{ gap: spacing.sm }}>
            <Button title="Ergebnis eintragen" icon="check" disabled={nothing} onPress={() => onFinish(result, counts)} />
            {nothing && <Button title="Schließen ohne Eintrag" variant="secondary" onPress={onClose} />}
          </View>
        ) : !watch.running ? (
          <View style={{ gap: spacing.sm }}>
            <Button title={watch.started ? 'Fortsetzen' : 'Start'} icon="play" onPress={watch.start} />
            {watch.started && <Button title="Beenden" variant="secondary" onPress={() => setStopped(Math.round(t))} />}
          </View>
        ) : (
          <View style={{ gap: spacing.sm }}>
            {(timer.mode === 'amrap' || timer.mode === 'fortime') && countdown <= 0 && (
              <Button title={timer.mode === 'fortime' && rounds === target - 1 ? 'Letzte Runde fertig' : 'Runde fertig'} icon="plus" onPress={() => setRounds(rounds + 1)} />
            )}
            {timer.mode === 'guided' && countdown <= 0 && (
              <Button title={guided.index === steps.length - 1 ? 'Fertig' : 'Weiter'} icon="skip-next" onPress={() => setGuided({ index: guided.index + 1, since: t })} />
            )}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {timer.mode === 'guided' && guided.index > 0 && <Button title="Zurück" variant="secondary" style={{ flex: 1 }} onPress={() => setGuided({ index: guided.index - 1, since: t })} />}
              <Button title="Pause" icon="pause" variant="secondary" style={{ flex: 1 }} onPress={watch.pause} />
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const totalSeconds = (steps: { seconds: number | null; rest: number }[]) =>
  steps.reduce((sum, s, i) => sum + (s.seconds ?? 0) + (i === steps.length - 1 ? 0 : s.rest), 0);

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, borderRadius: radius.md },
  big: { fontSize: 88, fontWeight: '800', fontVariant: ['tabular-nums'], lineHeight: 96 },
});
