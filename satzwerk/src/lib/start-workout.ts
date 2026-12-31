import { router } from 'expo-router';

import { createRoutine, getRoutine } from '@/db/repo/routines';
import { lastRoutineSets } from '@/db/repo/workouts';
import { draftToRoutineExercises, prefillFromLast, routineToDraftExercises } from '@/domain/routine';
import type { DraftExercise } from '@/domain/workout';
import { useActiveWorkout } from '@/stores/active-workout';
import { useSettings } from '@/stores/settings';

import { confirmAction } from './confirm';

/** Startet ein Workout; fragt nach, falls bereits eines läuft. */
export function startWorkoutFrom(name: string, exercises: DraftExercise[], routineId: string | null = null): void {
  const go = () => {
    useActiveWorkout.getState().start({ name, routineId, exercises });
    router.push('/workout/active');
  };
  if (useActiveWorkout.getState().draft) {
    confirmAction('Workout läuft bereits', 'Das laufende Workout wird verworfen.', 'Verwerfen & starten', () => {
      useActiveWorkout.getState().discard();
      go();
    });
  } else {
    go();
  }
}

/** Speichert fertige Übungen als Routine; `folderId` für Pläne aus mehreren Workouts. */
export const saveAsRoutine = (name: string, notes: string, exercises: DraftExercise[], folderId: string | null = null): Promise<string> =>
  createRoutine({ name, notes, folderId, exercises: draftToRoutineExercises(exercises), source: 'library' });

/** Startet eine Routine; Gewichte vom letzten Mal werden eingetragen (abschaltbar in den Einstellungen). */
export async function startRoutine(id: string): Promise<void> {
  const routine = await getRoutine(id);
  if (!routine) return;
  const exercises = routineToDraftExercises(routine.exercises);
  const last = useSettings.getState().prefillLast ? await lastRoutineSets(id, routine.updatedAt.getTime()) : {};
  startWorkoutFrom(routine.name, prefillFromLast(exercises, last), id);
}
