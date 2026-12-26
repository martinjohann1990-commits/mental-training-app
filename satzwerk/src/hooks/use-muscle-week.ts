import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { setsSinceQuery } from '@/db/repo/workouts';
import type { Muscle } from '@/domain/catalog';
import { type MuscleGoalRow, muscleGoalRows } from '@/domain/muscle-goals';
import { muscleDistribution, startOfWeek } from '@/domain/stats';
import { useSettings } from '@/stores/settings';

import { useExerciseMap } from './use-exercise-map';

/** Sätze je Muskelgruppe in der laufenden Woche (ab Montag) und Fortschritt der Ziele. */
export function useMuscleWeek(now: number): { sets: Map<Muscle, number>; rows: MuscleGoalRow[] } {
  const since = startOfWeek(now);
  const { data } = useLiveQuery(setsSinceQuery(since), [since]);
  const map = useExerciseMap();
  const goals = useSettings((s) => s.muscleGoals);
  return useMemo(() => {
    const week = muscleDistribution(data, (id) => {
      const e = map.get(id);
      return e && { primary: e.primaryMuscle, secondary: e.secondaryMuscles };
    });
    return { sets: new Map(week.map((w) => [w.muscle, w.sets])), rows: muscleGoalRows(goals, week) };
  }, [data, map, goals]);
}
