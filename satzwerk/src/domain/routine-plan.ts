/** Hilfen für die Startseite: geschätzte Dauer und nächste Routine im Wechsel. */
import type { RoutineExerciseData } from './routine';

/** Grobe Dauer in Minuten: Satz ≈ 40 s + Pause; Supersätze pausieren nur einmal pro Runde. */
export function estimateMinutes(exercises: RoutineExerciseData[]): number {
  let sec = 0;
  exercises.forEach((e, i) => {
    if (e.interval) {
      sec += e.interval.mode === 'tabata' ? e.interval.rounds * (e.interval.workSeconds + e.interval.restSeconds) : e.interval.minutes * 60;
      return;
    }
    const lastOfGroup = e.supersetGroup === null || exercises[i + 1]?.supersetGroup !== e.supersetGroup;
    for (const s of e.sets) sec += (s.duration ?? 40) + (lastOfGroup ? e.restSeconds : 10);
  });
  return Math.max(5, Math.round(sec / 60 / 5) * 5);
}

type RoutineLite = { id: string; folderId: string | null; exercises: unknown[] };

/**
 * Nächste Routine: im zuletzt trainierten Ordner (= Plan) die Routine nach der letzten, reihum.
 * Ohne Verlauf die erste Routine mit Übungen.
 */
export function nextRoutine<T extends RoutineLite>(routines: T[], lastUsed: Map<string, number>): T | null {
  const usable = routines.filter((r) => r.exercises.length > 0);
  if (usable.length === 0) return null;
  const last = usable.filter((r) => lastUsed.has(r.id)).sort((a, b) => lastUsed.get(b.id)! - lastUsed.get(a.id)!)[0];
  if (!last) return usable[0];
  const plan = usable.filter((r) => r.folderId === last.folderId);
  return plan[(plan.indexOf(last) + 1) % plan.length];
}
