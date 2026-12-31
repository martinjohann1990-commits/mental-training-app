import { useMemo } from 'react';

import { libraryBlock } from '@/data/library';
import type { HistoryData } from '@/db/repo/history';
import { buildParts, type LibraryPart, type LibraryWorkout, requiredEquipment, withWeights, workoutParts } from '@/domain/library';

import { useExerciseMap } from './use-exercise-map';

/** Fertige Blöcke und Workouts in Übungen umwandeln; bekannte Gewichte sind schon eingetragen. */
export function useLibrary(history: HistoryData | null) {
  const map = useExerciseMap();
  return useMemo(() => {
    // Historie ist chronologisch: der letzte Eintrag gewinnt.
    const weights = new Map<string, number>();
    for (const s of history?.sets ?? []) if (s.weight !== null && s.weight > 0) weights.set(s.exerciseId, s.weight);
    const loggingOf = (id: string) => map.get(id)?.loggingType ?? 'weight_reps';
    return {
      loggingOf,
      nameOf: (id: string) => map.get(id)?.name ?? 'Übung',
      partsOf: (w: LibraryWorkout) => workoutParts(w, libraryBlock),
      equipmentOf: (parts: readonly LibraryPart[]) => requiredEquipment(parts, (id) => map.get(id)?.equipment ?? []),
      build: (parts: readonly LibraryPart[]) => withWeights(buildParts(parts, loggingOf), (id) => weights.get(id) ?? null),
    };
  }, [map, history]);
}
