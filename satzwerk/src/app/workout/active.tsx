import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormScrollView, KeyboardScreen } from '@/components/form-scroll';
import { ExerciseListEditor } from '@/components/workout/exercise-list-editor';
import { RestBar, useNow } from '@/components/workout/rest-bar';
import { SetTimerBar } from '@/components/workout/set-timer-bar';
import { AppText, Button, EmptyState, TextField } from '@/components/ui';
import { type PreviousSet, previousSetsFor } from '@/db/repo/workouts';
import { alignPrevious } from '@/domain/draft-ops';
import { liveRecords } from '@/domain/live-records';
import { PR_LABELS } from '@/domain/stats';
import { formatDuration, formatVolume } from '@/domain/units';
import { nextExerciseAfter } from '@/domain/watch';
import { fieldsFor, workoutSummary } from '@/domain/workout';
import { useExerciseMap } from '@/hooks/use-exercise-map';
import { useHistory } from '@/hooks/use-history';
import { useKeepScreenOn } from '@/hooks/use-keep-screen-on';
import { confirmAction, notify } from '@/lib/confirm';
import { formatPRValue } from '@/lib/format-pr';
import { celebrate, tapFeedback } from '@/lib/rest-alerts';
import { useActiveWorkout } from '@/stores/active-workout';
import { useSettings } from '@/stores/settings';
import { showSnack } from '@/stores/snackbar';
import { spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

function ElapsedTitle({ startedAt }: { startedAt: number }) {
  const now = useNow(1000);
  return (
    <AppText style={{ fontWeight: '800', fontSize: 18, fontVariant: ['tabular-nums'] }}>
      {formatDuration((now - startedAt) / 1000)}
    </AppText>
  );
}

function HintBar({ text, onDone }: { text: string; onDone: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const t = setTimeout(onDone, 3500);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.restWrap, { bottom: Math.max(insets.bottom, spacing.md), backgroundColor: c.surfaceAlt, borderColor: c.accent, borderWidth: 1, borderRadius: 16, padding: spacing.md }]}>
      <AppText style={{ fontWeight: '700', textAlign: 'center' }}>{text}</AppText>
    </View>
  );
}

export default function ActiveWorkoutScreen() {
  useKeepScreenOn();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const map = useExerciseMap();
  const store = useActiveWorkout();
  const draft = store.draft;
  const unit = useSettings((s) => s.unit);
  const [previous, setPrevious] = useState<Record<string, PreviousSet[]>>({});

  const history = useHistory();
  const records = useMemo(() => (history && draft ? liveRecords(history.sets, draft.exercises) : undefined), [history, draft]);

  const setScreenOpen = store.setScreenOpen;
  useEffect(() => {
    setScreenOpen(true);
    return () => setScreenOpen(false);
  }, [setScreenOpen]);

  const exerciseIds = useMemo(() => (draft?.exercises ?? []).map((e) => e.exerciseId).sort().join(','), [draft?.exercises]);
  useEffect(() => {
    let cancelled = false;
    if (!exerciseIds) return;
    void previousSetsFor(exerciseIds.split(',')).then((p) => !cancelled && setPrevious(p));
    return () => {
      cancelled = true;
    };
  }, [exerciseIds]);

  if (!draft) {
    return (
      <View style={{ flex: 1 }}>
        <Stack.Screen options={{ title: 'Workout' }} />
        <EmptyState icon="dumbbell" title="Kein laufendes Workout" text="Starte ein Workout im Tab „Training“." />
        <View style={{ padding: spacing.lg }}>
          <Button title="Zum Training" onPress={() => router.replace('/')} />
        </View>
      </View>
    );
  }

  const summary = workoutSummary(draft);
  const totalSets = draft.exercises.reduce((n, e) => n + e.sets.length, 0);

  /** Name der Übung, mit der es nach der Pause weitergeht (für die Benachrichtigung). */
  const nextExerciseName = (exKey: string, setKey: string) => {
    const next = nextExerciseAfter(draft.exercises, exKey, setKey);
    return next && map.get(next.exerciseId)?.name;
  };

  return (
    <KeyboardScreen>
      <Stack.Screen
        options={{
          headerTitle: () => <ElapsedTitle startedAt={draft.startedAt} />,
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Workout beenden"
              onPress={() => {
                if (summary.sets === 0) {
                  notify('Noch keine Sätze', 'Hake mindestens einen Satz ab oder verwirf das Workout.');
                  return;
                }
                router.push('/workout/finish');
              }}
              style={[styles.finish, { backgroundColor: c.accent }]}>
              <AppText style={{ color: c.onAccent, fontWeight: '800' }}>Beenden</AppText>
            </Pressable>
          ),
        }}
      />
      <View
        accessible
        accessibilityLabel={`${summary.sets} von ${totalSets} Sätzen geschafft`}
        style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="caption" muted>
            {summary.sets} / {totalSets} Sätze
          </AppText>
          <AppText variant="caption" muted>
            {formatVolume(summary.volume, unit)}
          </AppText>
        </View>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.success, width: `${totalSets ? (summary.sets / totalSets) * 100 : 0}%` }} />
        </View>
      </View>
      <FormScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md, paddingBottom: 140 }}>
        <TextField value={draft.name} onChangeText={store.rename} accessibilityLabel="Name des Workouts" style={{ fontWeight: '700', fontSize: 18 }} />
        <ExerciseListEditor
          mode="workout"
          exercises={draft.exercises}
          onChange={store.setExercises}
          previous={previous}
          history={history}
          records={records}
          onToggleSet={(exKey, setKey) => {
            const ex = draft.exercises.find((e) => e.key === exKey);
            if (!ex) return;
            const info = map.get(ex.exerciseId);
            const idx = ex.sets.findIndex((s) => s.key === setKey);
            const fallback = alignPrevious(ex.sets, previous[ex.exerciseId])[idx] ?? null;
            const ok = store.toggleSet(exKey, setKey, info?.loggingType ?? 'weight_reps', fallback, nextExerciseName(exKey, setKey));
            if (!ok) return notify('Satz leer', 'Trage zuerst Wiederholungen bzw. Zeit ein.');
            Keyboard.dismiss();
            // Mit dem Stand nach dem Abhaken rechnen (leere Felder wurden evtl. aufgefüllt).
            const now = useActiveWorkout.getState().draft;
            const record = history && now ? liveRecords(history.sets, now.exercises).get(setKey) : undefined;
            if (!record) return tapFeedback();
            celebrate();
            showSnack(`🏆 Neuer Rekord! ${info?.name ?? 'Übung'} – ${PR_LABELS[record.kind]}: ${formatPRValue(record.kind, record.value, unit, ex.exerciseId)}`);
          }}
          timedSet={draft.timer?.set ?? null}
          onStartTimer={(exKey, setKey) => {
            const ex = draft.exercises.find((e) => e.key === exKey);
            const idx = ex?.sets.findIndex((s) => s.key === setKey) ?? -1;
            if (!ex || idx < 0) return;
            const loggingType = map.get(ex.exerciseId)?.loggingType ?? 'weight_reps';
            Keyboard.dismiss();
            store.startSetTimer({
              ex: exKey,
              set: setKey,
              // Nur bei Übungen mit eigenem Zeitfeld ist die Dauer eine Vorgabe.
              target: fieldsFor(loggingType).includes('duration') ? ex.sets[idx].duration : null,
              autoStop: loggingType === 'duration',
              loggingType,
              fallback: alignPrevious(ex.sets, previous[ex.exerciseId])[idx] ?? null,
              next: nextExerciseName(exKey, setKey) ?? null,
            });
          }}
          onIntervalResult={(exKey, config, reps) => store.applyInterval(exKey, config, reps)}
        />

        <Button
          title="Workout verwerfen"
          icon="trash-can-outline"
          variant="danger"
          onPress={() =>
            confirmAction('Workout verwerfen?', 'Alle Eingaben dieses Workouts gehen verloren.', 'Verwerfen', () => {
              store.discard();
              router.replace('/');
            })
          }
        />
      </FormScrollView>

      {store.hint && !draft.rest && !draft.timer && <HintBar key={store.hint.id} text={store.hint.text} onDone={store.clearHint} />}
      {draft.timer && (
        <View style={[styles.restWrap, { bottom: Math.max(insets.bottom, spacing.md) }]}>
          <SetTimerBar timer={draft.timer} name={map.get(draft.exercises.find((e) => e.key === draft.timer?.ex)?.exerciseId ?? '')?.name ?? 'Satz'} />
        </View>
      )}
      {draft.rest && !draft.timer && (
        <View style={[styles.restWrap, { bottom: Math.max(insets.bottom, spacing.md) }]}>
          <RestBar rest={draft.rest} onAdjust={store.adjustRest} onSkip={store.skipRest} />
        </View>
      )}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  finish: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, marginRight: 8 },
  restWrap: { position: 'absolute', left: spacing.lg, right: spacing.lg },
});
