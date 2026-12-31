import { emptySet, type DraftExercise, newKey, normalizeGroups, type SetValues, withoutSetTime, type WorkoutBlock } from './workout';

/** Struktur, wie sie in der Routine gespeichert wird (identisch zu db/schema RoutineExercise). */
export type RoutineExerciseData = {
  exerciseId: string;
  supersetGroup: number | null;
  restSeconds: number;
  note: string;
  interval: DraftExercise['interval'];
  block?: WorkoutBlock | null;
  sets: (SetValues & { type: DraftExercise['sets'][number]['type'] })[];
};

/** Routine → Entwurf (Werte als Vorgabe eingetragen, nichts abgehakt). */
export function routineToDraftExercises(exercises: RoutineExerciseData[]): DraftExercise[] {
  return normalizeGroups(
    exercises.map((e) => ({
      key: newKey(),
      exerciseId: e.exerciseId,
      supersetGroup: e.supersetGroup,
      restSeconds: e.restSeconds,
      note: e.note,
      interval: e.interval,
      block: e.block ?? null,
      sets: (e.sets.length > 0 ? e.sets : [{ ...emptySet() }]).map((s) => ({
        ...emptySet(s.type),
        weight: s.weight,
        reps: s.reps,
        repsRight: s.repsRight,
        duration: s.duration,
        distance: s.distance,
      })),
    })),
  );
}

export type LastSet = SetValues & { type: DraftExercise['sets'][number]['type'] };
/** Sätze je Übung aus dem letzten Workout dieser Routine; je Vorkommen der Übung eine Liste. */
export type LastSets = Record<string, LastSet[][]>;

const max = (a: number | null, b: number | null) => (a === null || b === null ? a : Math.max(a, b));

/**
 * Trägt die Gewichte vom letzten Mal in ein neues Workout ein. Die Wdh. der Routine bleiben
 * als Ziel stehen; nur ohne Gewicht (Körpergewicht, Zeit) zählt der bessere Wert vom letzten Mal.
 */
export function prefillFromLast(exercises: DraftExercise[], last: LastSets): DraftExercise[] {
  const seen = new Map<string, number>();
  return exercises.map((e) => {
    const nth = seen.get(e.exerciseId) ?? 0;
    seen.set(e.exerciseId, nth + 1);
    const prev = last[e.exerciseId]?.[nth];
    if (!prev?.length) return e;
    const warm = prev.filter((s) => s.type === 'warmup');
    const work = prev.filter((s) => s.type !== 'warmup');
    // Gleiches Gewicht in allen Sätzen: zusätzliche Sätze bekommen das Gewicht des letzten Satzes.
    const uniform = new Set(e.sets.filter((s) => s.type !== 'warmup').map((s) => s.weight)).size <= 1;
    let w = 0;
    let n = 0;
    return {
      ...e,
      sets: e.sets.map((s) => {
        const p = s.type === 'warmup' ? warm[w++] : (work[n++] ?? (uniform ? work[work.length - 1] : undefined));
        if (!p) return s;
        if (p.weight !== null) return { ...s, weight: p.weight };
        if (s.weight !== null || s.type === 'warmup' || e.interval || e.block) return s;
        return {
          ...s,
          reps: max(s.reps, p.reps),
          repsRight: max(s.repsRight, p.repsRight),
          duration: max(s.duration, p.duration),
          distance: max(s.distance, p.distance),
        };
      }),
    };
  });
}

/** Entwurf → Routine. `onlyCompleted` für „Workout als Routine speichern“. */
export function draftToRoutineExercises(exercises: DraftExercise[], onlyCompleted = false): RoutineExerciseData[] {
  return normalizeGroups(exercises)
    .map((e) => ({
      exerciseId: e.exerciseId,
      supersetGroup: e.supersetGroup,
      restSeconds: e.restSeconds,
      note: e.note,
      interval: e.interval,
      // Das Ergebnis gehört zum Workout, nicht zur Vorlage.
      ...(e.block ? { block: { id: e.block.id, name: e.block.name, kind: e.block.kind, timer: e.block.timer } } : {}),
      sets: e.sets
        .filter((s) => !onlyCompleted || s.completed)
        .map(withoutSetTime)
        .map((s) => ({
          type: s.type,
          weight: s.weight,
          reps: s.reps,
          repsRight: s.repsRight,
          duration: s.duration,
          distance: s.distance,
        })),
    }))
    .filter((e) => e.sets.length > 0 || !onlyCompleted);
}
