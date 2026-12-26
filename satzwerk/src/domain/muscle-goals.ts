/** Wochenziele je Muskelgruppe (Arbeitssätze pro Woche). Rein und testbar. */
import { MUSCLE_KEYS, type Muscle } from './catalog';

export type MuscleGoals = Partial<Record<Muscle, number>>;

/** Gruppen, für die ein Satz-Ziel sinnvoll ist. */
export const MAIN_MUSCLES: Muscle[] = ['chest', 'lats', 'upper_back', 'shoulders', 'biceps', 'triceps', 'abs', 'glutes', 'quads', 'hamstrings', 'calves'];
export const OTHER_MUSCLES: Muscle[] = MUSCLE_KEYS.filter((m) => !MAIN_MUSCLES.includes(m) && m !== 'full_body' && m !== 'cardio');

export const MUSCLE_GOAL_PRESETS = [
  { key: 'keep', label: 'Erhalten · 6', sets: 6 },
  { key: 'build', label: 'Aufbau · 10', sets: 10 },
  { key: 'high', label: 'Viel · 14', sets: 14 },
] as const;
export const MAX_MUSCLE_GOAL = 40;

export const presetGoals = (sets: number): MuscleGoals => Object.fromEntries(MAIN_MUSCLES.map((m) => [m, sets]));

/** Gespeicherten Wert prüfen: nur bekannte Muskeln mit ganzen Zielen von 1 bis 40. */
export function parseMuscleGoals(raw: unknown): MuscleGoals {
  if (!raw || typeof raw !== 'object') return {};
  const out: MuscleGoals = {};
  for (const m of [...MAIN_MUSCLES, ...OTHER_MUSCLES]) {
    const v = (raw as Record<string, unknown>)[m];
    if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_MUSCLE_GOAL) out[m] = v;
  }
  return out;
}

/** Ziel setzen; 0 entfernt es. */
export function withMuscleGoal(goals: MuscleGoals, muscle: Muscle, sets: number): MuscleGoals {
  const out = { ...goals };
  if (sets <= 0) delete out[muscle];
  else out[muscle] = Math.min(MAX_MUSCLE_GOAL, Math.round(sets));
  return out;
}

export type MuscleGoalRow = { muscle: Muscle; sets: number; goal: number; done: boolean };

/** Fortschritt aller gesetzten Ziele in fester Reihenfolge. */
export function muscleGoalRows(goals: MuscleGoals, week: { muscle: Muscle; sets: number }[]): MuscleGoalRow[] {
  const sets = new Map(week.map((w) => [w.muscle, w.sets]));
  return [...MAIN_MUSCLES, ...OTHER_MUSCLES].flatMap((muscle) => {
    const goal = goals[muscle];
    if (!goal) return [];
    const n = sets.get(muscle) ?? 0;
    return [{ muscle, sets: n, goal, done: n >= goal }];
  });
}

/** Offene Ziele mit dem größten Rückstand zuerst (gleicher Rückstand: feste Reihenfolge). */
export function mostBehind(rows: MuscleGoalRow[], limit: number): MuscleGoalRow[] {
  return rows
    .filter((r) => !r.done)
    .sort((a, b) => a.sets / a.goal - b.sets / b.goal)
    .slice(0, limit);
}
