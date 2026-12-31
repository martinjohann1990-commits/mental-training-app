import { cardioSpeed, estimate1RM, holdTime, type HistorySet, type PRKind } from './stats';
import type { DraftExercise, DraftSet } from './workout';

export type LiveRecord = { kind: PRKind; value: number };

type Kind = Extract<PRKind, 'weight' | 'e1rm' | 'reps' | 'duration' | 'distance' | 'speed'>;
type Values = Pick<HistorySet, 'type' | 'weight' | 'reps' | 'repsRight' | 'duration' | 'distance'>;

/** Reihenfolge = Wichtigkeit: Schlägt ein Satz mehrere Bestwerte, zählt der erste. */
const KINDS: Kind[] = ['weight', 'e1rm', 'reps', 'distance', 'duration', 'speed'];

function valueOf(kind: Kind, s: Values): number | null {
  const loaded = (s.weight ?? 0) > 0;
  switch (kind) {
    case 'weight':
      return loaded ? s.weight : null;
    case 'e1rm':
      return estimate1RM(s.weight, s.reps);
    case 'reps':
      // Mit Gewicht wären viele leichte Wdh. kein echter Rekord.
      return loaded ? null : (s.reps ?? 0) + (s.repsRight ?? 0) || null;
    case 'duration':
      return loaded ? null : holdTime(s);
    case 'distance':
      return s.distance;
    case 'speed':
      return cardioSpeed(s);
  }
}

/**
 * Neue Bestwerte im laufenden Workout, je abgehaktem Satz. Wie bei `prsInWorkout` zählt
 * ein Rekord nur, wenn die Übung schon einmal trainiert wurde. Jeder Satz muss auch die
 * vorherigen Sätze des Workouts übertreffen.
 */
export function liveRecords(history: HistorySet[], exercises: DraftExercise[]): Map<string, LiveRecord> {
  const result = new Map<string, LiveRecord>();
  const bestOf = new Map<string, Partial<Record<Kind, number>>>();
  const raise = (best: Partial<Record<Kind, number>>, s: Values) => {
    for (const k of KINDS) {
      const v = valueOf(k, s);
      if (v !== null && v > (best[k] ?? 0)) best[k] = v;
    }
  };
  const ids = new Set(exercises.filter((e) => e.sets.some((s) => s.completed)).map((e) => e.exerciseId));
  for (const s of history) {
    if (s.type === 'warmup' || !ids.has(s.exerciseId)) continue;
    const best = bestOf.get(s.exerciseId) ?? {};
    raise(best, s);
    bestOf.set(s.exerciseId, best);
  }
  for (const e of exercises) {
    const best = bestOf.get(e.exerciseId);
    // Intervall-Runden (EMOM, Tabata) sind keine Bestversuche.
    if (!best || e.interval) continue;
    for (const s of e.sets as DraftSet[]) {
      if (!s.completed || s.type === 'warmup') continue;
      for (const kind of KINDS) {
        const value = valueOf(kind, s);
        if (value !== null && best[kind] !== undefined && value > best[kind] + 1e-9) {
          result.set(s.key, { kind, value });
          break;
        }
      }
      raise(best, s);
    }
  }
  return result;
}
