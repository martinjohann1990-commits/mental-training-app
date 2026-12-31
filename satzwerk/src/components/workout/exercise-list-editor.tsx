import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import type { HistoryData } from '@/db/repo/history';
import type { PreviousSet } from '@/db/repo/workouts';
import { applyAmrap, applyBlockSets } from '@/domain/block';
import * as ops from '@/domain/draft-ops';
import { PROFILE_BY_EXERCISE } from '@/domain/form/profiles';
import type { LiveRecord } from '@/domain/live-records';
import { currentOneRepMax, FREE_WEIGHT, lastWorkSets, type Suggestion, suggestSet, warmupPlan, type WeightRule } from '@/domain/strength';
import { type DraftExercise, type DraftSet, fieldsFor, type IntervalConfig, toggleSupersetWithNext } from '@/domain/workout';
import { useActiveEquipment } from '@/hooks/use-equipment';
import { useExerciseMap } from '@/hooks/use-exercise-map';
import { useWeightRules } from '@/hooks/use-weight-rules';
import { useSettings } from '@/stores/settings';
import { showSnack } from '@/stores/snackbar';
import { spacing } from '@/theme/colors';

import { ExercisePicker } from '../exercise-picker';
import { AppText, Button } from '../ui';
import { BlockCard } from './block-card';
import { BlockRunner } from './block-runner';
import { type CardMode, ExerciseCard } from './exercise-card';
import { InsertBlockModal } from './insert-block';
import { IntervalTimer } from './interval-timer';
import { OneRepMaxSheet } from './one-rep-max';
import { ReorderSheet } from './reorder-sheet';
import { ExerciseMenuSheet, PlateCalculatorSheet, SetDetailSheet, WeightPickerSheet } from './sheets';

type Props = {
  mode: CardMode;
  exercises: DraftExercise[];
  onChange: (fn: (list: DraftExercise[]) => DraftExercise[]) => void;
  previous?: Record<string, PreviousSet[]>;
  history: HistoryData | null;
  /** Neue Bestwerte je Satz (Workout-Modus). */
  records?: ReadonlyMap<string, LiveRecord>;
  /** Nur im Workout-Modus. */
  onToggleSet?: (exKey: string, setKey: string) => void;
  /** Stoppuhr für einen Satz starten (Workout-Modus). */
  onStartTimer?: (exKey: string, setKey: string) => void;
  timedSet?: string | null;
  onIntervalResult?: (exKey: string, config: IntervalConfig, totalReps: number | null) => void;
};

const GROUP_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Übungsliste mit allen Bearbeitungs-Sheets. Gemeinsam für Live-Workout und Routinen-Editor. */
export function ExerciseListEditor({ mode, exercises, onChange, previous, history, records, onToggleSet, onStartTimer, timedSet, onIntervalResult }: Props) {
  const map = useExerciseMap();
  const unit = useSettings((s) => s.unit);
  const equipment = useActiveEquipment();
  const defaultRest = useSettings((s) => s.defaultRest);
  const ruleFor = useWeightRules();
  const [now] = useState(() => Date.now());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [replaceFor, setReplaceFor] = useState<string | null>(null);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<{ ex: string; view: 'main' | 'rest' } | null>(null);
  const [setFor, setSetFor] = useState<{ ex: string; set: string } | null>(null);
  const [weightFor, setWeightFor] = useState<{ ex: string; set: string; all?: boolean } | null>(null);
  const [following, setFollowing] = useState(mode !== 'log');
  const [platesFor, setPlatesFor] = useState<string | null>(null);
  const [intervalFor, setIntervalFor] = useState<string | null>(null);
  const [insertOpen, setInsertOpen] = useState(false);
  /** Erste Übung des Blocks, dessen Ablauf läuft. */
  const [runFor, setRunFor] = useState<string | null>(null);
  const [oneRmFor, setOneRmFor] = useState<string | null>(null);

  /** Gewichtsregel, 1RM und Vorschlag je Übung (nur bei Gewicht × Wdh. sinnvoll). */
  const coach = useMemo(() => {
    const result = new Map<string, { rule: WeightRule; oneRepMax: ReturnType<typeof currentOneRepMax>; suggestion: Suggestion | null; loadable: boolean; warmup: ReturnType<typeof warmupPlan> }>();
    for (const ex of exercises) {
      const info = map.get(ex.exerciseId);
      const rule = info ? ruleFor(info.equipment) : FREE_WEIGHT;
      const loadable = info?.loggingType === 'weight_reps' || info?.loggingType === 'reps_per_side';
      if (mode === 'log' || !loadable || !history) {
        result.set(ex.key, { rule, oneRepMax: null, suggestion: null, loadable, warmup: [] });
        continue;
      }
      const oneRepMax = currentOneRepMax(history.sets, ex.exerciseId, now);
      const work = ex.sets.filter((s) => s.type !== 'warmup');
      const suggestion = ex.interval ? null : suggestSet({ last: lastWorkSets(history.sets, ex.exerciseId), oneRepMax, targetReps: work.find((s) => s.reps)?.reps ?? null, rule });
      const workWeight = Math.max(0, ...work.map((s) => s.weight ?? 0)) || (suggestion?.weight ?? 0);
      const untouched = !ex.interval && ex.sets.every((s) => !s.completed && s.type !== 'warmup');
      result.set(ex.key, { rule, oneRepMax, suggestion, loadable, warmup: untouched && workWeight > 0 ? warmupPlan(workWeight, rule) : [] });
    }
    return result;
  }, [mode, exercises, map, ruleFor, history, now]);

  const supersetLabels = useMemo(() => {
    const labels = new Map<string, string>();
    for (const e of exercises) {
      if (e.supersetGroup === null) continue;
      const group = exercises.filter((x) => x.supersetGroup === e.supersetGroup);
      const letter = GROUP_LETTERS[(e.supersetGroup - 1) % GROUP_LETTERS.length];
      labels.set(e.key, `${group.length > 2 ? 'Zirkel' : 'Supersatz'} ${letter}${group.indexOf(e) + 1}`);
    }
    return labels;
  }, [exercises]);

  const menuIndex = exercises.findIndex((e) => e.key === menuFor?.ex);
  const menuEx = exercises[menuIndex];
  const setEx = exercises.find((e) => e.key === setFor?.ex);
  const setObj = setEx?.sets.find((s) => s.key === setFor?.set);
  const weightEx = exercises.find((e) => e.key === weightFor?.ex);
  const weightIndex = weightEx?.sets.findIndex((s) => s.key === weightFor?.set) ?? -1;
  const weightSet = weightEx?.sets[weightIndex];
  const oneRmEx = exercises.find((e) => e.key === oneRmFor);
  const oneRmCoach = oneRmFor ? coach.get(oneRmFor) : undefined;
  const replaceEx = exercises.find((e) => e.key === replaceFor);
  const nameOf = (ex: DraftExercise) => map.get(ex.exerciseId)?.name ?? 'Übung';
  const perSide = (ex: DraftExercise) => map.get(ex.exerciseId)?.loggingType === 'reps_per_side';
  const intervalEx = exercises.find((e) => e.key === intervalFor);
  const platesEx = exercises.find((e) => e.key === platesFor);

  const segments = ops.segments(exercises);
  const running = segments.find((s) => s.key === runFor);
  const setLogging = setEx ? (map.get(setEx.exerciseId)?.loggingType ?? 'weight_reps') : 'weight_reps';

  const patchSet = (exKey: string, setKey: string, patch: Partial<DraftSet>) =>
    onChange((l) => ops.patchSet(l, exKey, setKey, patch));

  const removeSet = (ex: DraftExercise, setKey: string) => {
    const index = ex.sets.findIndex((s) => s.key === setKey);
    const set = ex.sets[index];
    if (!set) return;
    onChange((l) => ops.removeSet(l, ex.key, setKey));
    showSnack('Satz gelöscht', { label: 'Rückgängig', onPress: () => onChange((l) => ops.insertSet(l, ex.key, index, set)) });
  };

  const removeExercise = (ex: DraftExercise) => {
    const before = exercises;
    onChange((l) => ops.removeExercise(l, ex.key));
    showSnack(`${nameOf(ex)} entfernt`, { label: 'Rückgängig', onPress: () => onChange((l) => ops.restoreExercise(l, before, ex.key)) });
  };

  const removeBlock = (segment: ops.Segment) => {
    const before = exercises;
    onChange((l) => ops.removeBlock(l, segment.exercises.map((e) => e.key)));
    showSnack(`${segment.block?.name ?? 'Block'} entfernt`, { label: 'Rückgängig', onPress: () => onChange(() => before) });
  };

  const insertWarmup = (ex: DraftExercise) => {
    const plan = coach.get(ex.key)?.warmup ?? [];
    onChange((l) => ops.setWarmups(l, ex.key, plan));
  };

  return (
    <View style={{ gap: spacing.md }}>
      {exercises.length > 1 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="label" muted>
            {exercises.length} Übungen
          </AppText>
          <Button title="Ordnen" icon="sort" variant="ghost" small onPress={() => setReorderOpen(true)} />
        </View>
      )}
      {segments.map((segment) => {
        const cards = segment.exercises.map((ex) => (
          <ExerciseCard
            key={ex.key}
            mode={mode}
            exercise={ex}
            info={map.get(ex.exerciseId)}
            unit={unit}
            previous={ops.alignPrevious(ex.sets, previous?.[ex.exerciseId])}
            suggestion={coach.get(ex.key)?.suggestion}
            records={records}
            canWarmup={!!coach.get(ex.key)?.warmup.length}
            hasWeightOptions={!!coach.get(ex.key)?.rule.options?.length}
            supersetLabel={supersetLabels.get(ex.key) ?? null}
            onOpenMenu={() => setMenuFor({ ex: ex.key, view: 'main' })}
            onEditRest={() => setMenuFor({ ex: ex.key, view: 'rest' })}
            onOpenDetails={() => router.push({ pathname: '/exercise/[id]', params: { id: ex.exerciseId } })}
            onReplace={() => setReplaceFor(ex.key)}
            onOpenOneRepMax={() => setOneRmFor(ex.key)}
            onWarmup={() => insertWarmup(ex)}
            onOpenSet={(setKey) => setSetFor({ ex: ex.key, set: setKey })}
            onPickWeight={(setKey) => setWeightFor({ ex: ex.key, set: setKey })}
            onPatchSet={(setKey, patch) => patchSet(ex.key, setKey, patch)}
            onAddSet={() => onChange((l) => ops.addSet(l, ex.key))}
            onRemoveSet={(setKey) => removeSet(ex, setKey)}
            onToggleSet={onToggleSet ? (setKey) => onToggleSet(ex.key, setKey) : undefined}
            onStartInterval={ex.interval && onIntervalResult ? () => setIntervalFor(ex.key) : undefined}
            onStartTimer={onStartTimer ? (setKey) => onStartTimer(ex.key, setKey) : undefined}
            timedSet={timedSet}
          />
        ));
        const { block } = segment;
        if (!block) return cards;
        const keys = segment.exercises.map((e) => e.key);
        return (
          <BlockCard
            key={segment.key}
            mode={mode}
            block={block}
            exercises={segment.exercises}
            infoOf={(id) => map.get(id)}
            unit={unit}
            onStart={mode === 'workout' ? () => setRunFor(segment.key) : undefined}
            onCompleteAll={mode === 'workout' ? () => onChange((l) => ops.completeSets(l, keys)) : undefined}
            onToggleSet={onToggleSet}
            onPickWeight={(exKey) => {
              const ex = segment.exercises.find((e) => e.key === exKey);
              const set = ex?.sets.find((s) => !s.completed) ?? ex?.sets[0];
              if (set) setWeightFor({ ex: exKey, set: set.key, all: true });
            }}
            onRemove={() => removeBlock(segment)}>
            {cards}
          </BlockCard>
        );
      })}

      <Button title="Übung hinzufügen" icon="plus" variant="secondary" onPress={() => setPickerOpen(true)} />
      {mode !== 'log' && <Button title="Warm-up oder Finisher einfügen" icon="playlist-plus" variant="secondary" onPress={() => setInsertOpen(true)} />}

      {insertOpen && (
        <InsertBlockModal
          started={exercises.some((e) => e.sets.some((s) => s.completed))}
          empty={exercises.length === 0}
          history={history}
          onClose={() => setInsertOpen(false)}
          onInsert={(added, position, name) => {
            const keys = added.map((e) => e.key);
            onChange((l) => ops.insertExercises(l, added, position));
            setInsertOpen(false);
            showSnack(`${name} eingefügt`, { label: 'Rückgängig', onPress: () => onChange((l) => ops.removeBlock(l, keys)) });
          }}
        />
      )}

      {running?.block && (
        <BlockRunner
          block={running.block}
          exercises={running.exercises}
          infoOf={(id) => map.get(id)}
          unit={unit}
          onClose={() => setRunFor(null)}
          onFinish={(result, sets) => {
            const keys = running.exercises.map((e) => e.key);
            const timer = running.block?.timer;
            onChange((l) => (sets ? applyBlockSets(l, keys, sets, result, timer?.mode === 'interval' ? timer.work : null) : applyAmrap(l, keys, result)));
            setRunFor(null);
          }}
        />
      )}

      <ExercisePicker
        visible={pickerOpen}
        multi
        title="Übungen hinzufügen"
        onClose={() => setPickerOpen(false)}
        onPickMany={(ids) => {
          onChange((l) => ops.addExercises(l, ids, defaultRest));
          setPickerOpen(false);
        }}
        onPick={(id) => {
          onChange((l) => ops.addExercises(l, [id], defaultRest));
          setPickerOpen(false);
        }}
      />

      <ExercisePicker
        visible={!!replaceEx}
        title={replaceEx ? `${nameOf(replaceEx)} ersetzen` : undefined}
        similarTo={replaceEx && map.get(replaceEx.exerciseId)}
        onClose={() => setReplaceFor(null)}
        onPick={(id) => {
          if (replaceEx) onChange((l) => ops.replaceExercise(l, replaceEx.key, id));
          setReplaceFor(null);
        }}
      />

      <ReorderSheet
        visible={reorderOpen && exercises.length > 0}
        onClose={() => setReorderOpen(false)}
        items={exercises.map((e) => ({
          key: e.key,
          title: nameOf(e),
          subtitle: `${e.sets.length} ${e.sets.length === 1 ? 'Satz' : 'Sätze'}`,
          tag: supersetLabels.get(e.key) ?? null,
        }))}
        onMove={(key, to) => onChange((l) => ops.moveExerciseTo(l, key, to))}
        onRemove={(key) => {
          const ex = exercises.find((e) => e.key === key);
          if (ex) removeExercise(ex);
        }}
      />

      <ExerciseMenuSheet
        key={menuFor ? `${menuFor.ex}-${menuFor.view}` : 'none'}
        visible={!!menuEx}
        onClose={() => setMenuFor(null)}
        exercise={menuEx}
        name={menuEx ? (map.get(menuEx.exerciseId)?.name ?? 'Übung') : ''}
        initialView={menuFor?.view}
        canReorder={exercises.length > 1}
        showOneRepMax={mode !== 'log' && !!menuEx && !!coach.get(menuEx.key)?.loadable}
        canFilm={mode === 'workout' && !!menuEx && PROFILE_BY_EXERCISE.has(menuEx.exerciseId)}
        canWarmup={!!menuEx && !!coach.get(menuEx.key)?.warmup.length}
        hasNext={menuIndex >= 0 && menuIndex < exercises.length - 1}
        linkedWithNext={
          !!menuEx && menuEx.supersetGroup !== null && exercises[menuIndex + 1]?.supersetGroup === menuEx.supersetGroup
        }
        showPlates={!!menuEx && !!equipment && !!map.get(menuEx.exerciseId)?.equipment.includes('barbell')}
        onAction={(a) => {
          if (!menuEx) return;
          const k = menuEx.key;
          switch (a.type) {
            case 'note':
              onChange((l) => ops.patchExercise(l, k, { note: a.note }));
              break;
            case 'rest':
              onChange((l) => ops.patchExercise(l, k, { restSeconds: a.seconds }));
              break;
            case 'interval':
              onChange((l) => ops.patchExercise(l, k, { interval: a.config }));
              break;
            case 'superset':
              onChange((l) => toggleSupersetWithNext(l, l.findIndex((e) => e.key === k)));
              setMenuFor(null);
              break;
            case 'replace':
              setMenuFor(null);
              setReplaceFor(k);
              break;
            case 'reorder':
              setMenuFor(null);
              setReorderOpen(true);
              break;
            case 'onerm':
              setMenuFor(null);
              setOneRmFor(k);
              break;
            case 'warmup':
              insertWarmup(menuEx);
              setMenuFor(null);
              break;
            case 'remove':
              setMenuFor(null);
              removeExercise(menuEx);
              break;
            case 'plates':
              setMenuFor(null);
              setPlatesFor(k);
              break;
            case 'film':
              setMenuFor(null);
              router.push({ pathname: '/form/check', params: { exerciseId: menuEx.exerciseId } });
              break;
            case 'details':
              setMenuFor(null);
              router.push({ pathname: '/exercise/[id]', params: { id: menuEx.exerciseId } });
              break;
          }
        }}
      />

      <SetDetailSheet
        visible={!!setObj}
        set={setObj}
        showRpe={mode !== 'routine'}
        showTime={mode !== 'routine' && !fieldsFor(setLogging).includes('duration')}
        onStartTimer={
          onStartTimer && setFor
            ? () => {
                onStartTimer(setFor.ex, setFor.set);
                setSetFor(null);
              }
            : undefined
        }
        onClose={() => setSetFor(null)}
        onPatch={(patch) => setFor && patchSet(setFor.ex, setFor.set, patch)}
        onDelete={() => {
          if (setEx && setFor) removeSet(setEx, setFor.set);
          setSetFor(null);
        }}
      />

      <WeightPickerSheet
        visible={!!weightSet}
        title={weightEx ? nameOf(weightEx) : 'Gewicht'}
        options={(weightEx && coach.get(weightEx.key)?.rule.options) ?? []}
        value={weightSet?.weight ?? null}
        last={weightEx ? (ops.alignPrevious(weightEx.sets, previous?.[weightEx.exerciseId])[weightIndex]?.weight ?? null) : null}
        suggested={weightEx && weightSet?.type !== 'warmup' ? (coach.get(weightEx.key)?.suggestion?.weight ?? null) : null}
        unit={unit}
        following={following}
        onFollowingChange={setFollowing}
        onClose={() => setWeightFor(null)}
        onPick={(kg) => {
          if (weightFor) onChange((l) => (weightFor.all ? ops.setOpenWeights(l, weightFor.ex, kg) : ops.setWeight(l, weightFor.ex, weightFor.set, kg, following)));
          setWeightFor(null);
        }}
      />

      {oneRmEx && oneRmCoach && (
        <OneRepMaxSheet
          visible
          onClose={() => setOneRmFor(null)}
          title={nameOf(oneRmEx)}
          oneRepMax={oneRmCoach.oneRepMax}
          rule={oneRmCoach.rule}
          unit={unit}
          suggestion={oneRmCoach.suggestion}
          onFill={(v) => {
            onChange((l) => ops.fillOpenSets(l, oneRmEx.key, v, perSide(oneRmEx)));
            setOneRmFor(null);
          }}
          onTest={(plan) => {
            onChange((l) => ops.replaceOpenSets(l, oneRmEx.key, plan, perSide(oneRmEx)));
            setOneRmFor(null);
          }}
        />
      )}

      {platesEx && equipment && (
        <PlateCalculatorSheet
          visible
          onClose={() => setPlatesFor(null)}
          initialKg={platesEx.sets.find((s) => !s.completed && s.weight)?.weight ?? platesEx.sets[0]?.weight ?? null}
          equipment={equipment.config}
          unit={unit}
        />
      )}

      {intervalEx?.interval && (
        <IntervalTimer
          visible
          config={intervalEx.interval}
          exerciseName={map.get(intervalEx.exerciseId)?.name ?? 'Intervall'}
          onClose={() => setIntervalFor(null)}
          onFinish={(reps) => {
            onIntervalResult?.(intervalEx.key, intervalEx.interval!, reps);
            setIntervalFor(null);
          }}
        />
      )}
    </View>
  );
}
