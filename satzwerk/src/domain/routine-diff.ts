/**
 * Vergleich „Workout ↔ Routine“ und Überschreiben der Routine mit dem durchgeführten Workout.
 */
import type { RoutineExerciseData } from './routine';
import { draftToRoutineExercises } from './routine';
import { type DraftExercise, type SetValues, withoutSetTime } from './workout';

export type RoutineDiff = {
  added: string[];
  removed: string[];
  /** Andere Satzanzahl oder andere Satztypen. */
  sets: { exerciseId: string; from: number; to: number }[];
  /** Pause, Supersatz, Intervall oder Notiz geändert. */
  settings: string[];
  reordered: boolean;
  /** Übungen, bei denen abgehakte Sätze andere Werte haben als die Vorgabe. */
  values: string[];
  /** Aufbau geändert (alles außer reinen Werten). */
  structural: boolean;
};

const VALUE_KEYS: (keyof SetValues)[] = ['weight', 'reps', 'repsRight', 'duration', 'distance'];

/** Runden sind hier Ergebnis, nicht Vorgabe. */
const roundsAreResult = (d: DraftExercise) => !!d.interval || d.block?.timer?.mode === 'amrap';

/** Ordnet jeder Workout-Übung die passende Routinen-Übung zu (gleiche ID, der Reihe nach). */
function pairUp(original: RoutineExerciseData[], draft: DraftExercise[]): (number | null)[] {
  const used = new Set<number>();
  return draft.map((d) => {
    const i = original.findIndex((o, idx) => !used.has(idx) && o.exerciseId === d.exerciseId);
    if (i < 0) return null;
    used.add(i);
    return i;
  });
}

/** Mit welcher Übung ist eine Übung gruppiert? (Gruppennummern selbst sind nicht vergleichbar.) */
function partners(list: { exerciseId: string; supersetGroup: number | null }[], i: number): string {
  const g = list[i].supersetGroup;
  return g === null ? '' : list.filter((e) => e.supersetGroup === g).map((e) => e.exerciseId).join('+');
}

export function compareWithRoutine(original: RoutineExerciseData[], draft: DraftExercise[]): RoutineDiff {
  const pairs = pairUp(original, draft);
  const matched = pairs.filter((p): p is number => p !== null);
  const diff: RoutineDiff = {
    added: draft.filter((_, i) => pairs[i] === null).map((d) => d.exerciseId),
    removed: original.filter((_, i) => !matched.includes(i)).map((o) => o.exerciseId),
    sets: [],
    settings: [],
    reordered: matched.some((p, i) => i > 0 && p < matched[i - 1]),
    values: [],
    structural: false,
  };
  draft.forEach((d, i) => {
    const p = pairs[i];
    if (p === null) return;
    const o = original[p];
    // Leere Routinen-Übungen starten im Workout mit einem Satz (siehe routineToDraftExercises).
    const oTypes = o.sets.length ? o.sets.map((s) => s.type) : ['normal'];
    if (!roundsAreResult(d) && oTypes.join() !== d.sets.map((s) => s.type).join()) {
      diff.sets.push({ exerciseId: d.exerciseId, from: oTypes.length, to: d.sets.length });
    }
    if (
      o.restSeconds !== d.restSeconds ||
      o.note !== d.note ||
      JSON.stringify(o.interval ?? null) !== JSON.stringify(d.interval ?? null) ||
      partners(original, p) !== partners(draft, i)
    ) {
      diff.settings.push(d.exerciseId);
    }
    if (!roundsAreResult(d) && d.sets.some((s, si) => s.completed && VALUE_KEYS.some((k) => (o.sets[si]?.[k] ?? null) !== withoutSetTime(s)[k]))) {
      diff.values.push(d.exerciseId);
    }
  });
  // Gruppen ändern sich zwangsläufig, wenn Übungen dazukommen/wegfallen – trotzdem ist es eine Strukturänderung.
  diff.structural = diff.added.length > 0 || diff.removed.length > 0 || diff.sets.length > 0 || diff.settings.length > 0 || diff.reordered;
  return diff;
}

/**
 * Neue Routinen-Übungen aus dem Workout. Auch nicht abgehakte Sätze bleiben erhalten –
 * wer früher aufhört, verliert dadurch keine Übungen aus der Routine.
 * Bei Intervallen und AMRAP bleiben die ursprünglichen Vorgabesätze (die Runden sind Ergebnis, nicht Vorgabe).
 */
export function routineFromWorkout(original: RoutineExerciseData[], draft: DraftExercise[]): RoutineExerciseData[] {
  const pairs = pairUp(original, draft);
  return draftToRoutineExercises(draft).map((e, i) => {
    if (!roundsAreResult(draft[i])) return e;
    const p = pairs[i];
    return { ...e, sets: p !== null ? original[p].sets : e.sets.slice(0, 1) };
  });
}

/** Nur die Werte abgehakter Sätze übernehmen, Aufbau der Routine unverändert lassen. */
export function mergeValues(original: RoutineExerciseData[], draft: DraftExercise[]): RoutineExerciseData[] {
  const pairs = pairUp(original, draft);
  return original.map((o, oi) => {
    const d = draft[pairs.indexOf(oi)];
    if (!d || roundsAreResult(d)) return o;
    return {
      ...o,
      sets: o.sets.map((s, si) => {
        const raw = d.sets[si];
        if (!raw?.completed) return s;
        const done = withoutSetTime(raw);
        return { type: s.type, weight: done.weight, reps: done.reps, repsRight: done.repsRight, duration: done.duration, distance: done.distance };
      }),
    };
  });
}
