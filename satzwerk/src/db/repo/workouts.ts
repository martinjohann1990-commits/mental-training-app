import { and, asc, desc, eq, gt, gte, inArray, sql } from 'drizzle-orm';

import type { LastSets } from '@/domain/routine';
import type { DraftExercise, SetType, SetValues, WorkoutDraft } from '@/domain/workout';
import { newKey, pruneDraft, withoutSetTime } from '@/domain/workout';
import { newId } from '@/lib/id';

import { db } from '../client';
import { routines, workoutExercises, workouts, workoutSets, type WorkoutRow } from '../schema';

export type WorkoutMeta = { name: string; notes: string; rating: number | null; energy: number | null };

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function insertExercises(tx: Tx, workoutId: string, exercises: DraftExercise[]): Promise<void> {
  for (const [pos, ex] of exercises.entries()) {
    const wexId = newId('we_');
    await tx.insert(workoutExercises).values({
      id: wexId,
      workoutId,
      exerciseId: ex.exerciseId,
      position: pos,
      supersetGroup: ex.supersetGroup,
      restSeconds: ex.restSeconds,
      note: ex.note,
      interval: ex.interval,
      block: ex.block ?? null,
    });
    if (ex.sets.length > 0) {
      await tx.insert(workoutSets).values(
        ex.sets.map((s, i) => ({
          id: newId('ws_'),
          workoutExerciseId: wexId,
          position: i,
          type: s.type,
          weight: s.weight,
          reps: s.reps,
          repsRight: s.repsRight,
          duration: s.duration,
          distance: s.distance,
          rpe: s.rpe,
          note: s.note,
        })),
      );
    }
  }
}

/** Speichert ein abgeschlossenes Workout (nur abgehakte Sätze). */
export async function saveWorkout(draft: WorkoutDraft, meta: WorkoutMeta, endedAt = Date.now()): Promise<string> {
  const pruned = pruneDraft(draft);
  const id = newId('wo_');
  await db.transaction(async (tx) => {
    // Die Routine kann während des Workouts gelöscht worden sein – dann ohne Verweis speichern.
    const [routine] = draft.routineId ? await tx.select({ id: routines.id }).from(routines).where(eq(routines.id, draft.routineId)) : [];
    await tx.insert(workouts).values({
      id,
      name: meta.name.trim() || draft.name || 'Workout',
      routineId: routine?.id ?? null,
      startedAt: new Date(draft.startedAt),
      endedAt: new Date(endedAt),
      notes: meta.notes.trim(),
      rating: meta.rating,
      energy: meta.energy,
      createdAt: new Date(endedAt),
      updatedAt: new Date(endedAt),
    });
    await insertExercises(tx, id, pruned.exercises);
  });
  return id;
}

/** Gibt es schon ein Workout mit genau dieser Startzeit? (Uhr-App: nichts doppelt speichern) */
export async function workoutExistsAt(startedAt: number): Promise<boolean> {
  const rows = await db.select({ id: workouts.id }).from(workouts).where(eq(workouts.startedAt, new Date(startedAt))).limit(1);
  return rows.length > 0;
}

/** Überschreibt ein gespeichertes Workout samt aller Übungen und Sätze (nachträgliches Bearbeiten). */
export async function updateWorkout(id: string, meta: WorkoutMeta & { startedAt: number; endedAt: number }, exercises: DraftExercise[]): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .update(workouts)
      .set({
        name: meta.name.trim() || 'Workout',
        notes: meta.notes.trim(),
        rating: meta.rating,
        energy: meta.energy,
        startedAt: new Date(meta.startedAt),
        endedAt: new Date(meta.endedAt),
        updatedAt: new Date(),
      })
      .where(eq(workouts.id, id));
    // Sätze hängen per Fremdschlüssel (cascade) an den Übungen.
    await tx.delete(workoutExercises).where(eq(workoutExercises.workoutId, id));
    await insertExercises(tx, id, exercises);
  });
}

/** Voll qualifiziert – Drizzle würde in Unterabfragen sonst nur `id` schreiben (mehrdeutig). */
const WORKOUT_ID = sql.raw('"workouts"."id"');

export type WorkoutListItem = WorkoutRow & { exerciseCount: number; setCount: number; volume: number };

/** Workouts mit Kennzahlen, neueste zuerst. */
export const recentWorkoutsQuery = (limit = 20) =>
  db
    .select({
      id: workouts.id,
      name: workouts.name,
      routineId: workouts.routineId,
      startedAt: workouts.startedAt,
      endedAt: workouts.endedAt,
      notes: workouts.notes,
      rating: workouts.rating,
      energy: workouts.energy,
      createdAt: workouts.createdAt,
      updatedAt: workouts.updatedAt,
      exerciseCount: sql<number>`(select count(*) from ${workoutExercises} we where we.workout_id = ${WORKOUT_ID})`,
      setCount: sql<number>`(select count(*) from ${workoutSets} ws join ${workoutExercises} we on ws.workout_exercise_id = we.id where we.workout_id = ${WORKOUT_ID})`,
      volume: sql<number>`(select coalesce(sum(case when ws.type != 'warmup' and ws.weight > 0 then ws.weight * (coalesce(ws.reps,0) + coalesce(ws.reps_right,0)) else 0 end), 0) from ${workoutSets} ws join ${workoutExercises} we on ws.workout_exercise_id = we.id where we.workout_id = ${WORKOUT_ID})`,
    })
    .from(workouts)
    .orderBy(desc(workouts.startedAt))
    .limit(limit);

export type WorkoutDetail = WorkoutRow & {
  exercises: (Omit<DraftExercise, 'key' | 'sets'> & {
    id: string;
    sets: (SetValues & { id: string; type: DraftExercise['sets'][number]['type']; rpe: number | null; note: string })[];
  })[];
};

export async function getWorkoutDetail(id: string): Promise<WorkoutDetail | null> {
  const [w] = await db.select().from(workouts).where(eq(workouts.id, id));
  if (!w) return null;
  const exs = await db.select().from(workoutExercises).where(eq(workoutExercises.workoutId, id)).orderBy(workoutExercises.position);
  const sets = exs.length
    ? await db
        .select()
        .from(workoutSets)
        .where(inArray(workoutSets.workoutExerciseId, exs.map((e) => e.id)))
        .orderBy(workoutSets.position)
    : [];
  return {
    ...w,
    exercises: exs.map((e) => ({
      id: e.id,
      exerciseId: e.exerciseId,
      supersetGroup: e.supersetGroup,
      restSeconds: e.restSeconds,
      note: e.note,
      interval: e.interval ?? null,
      block: e.block ?? null,
      sets: sets
        .filter((s) => s.workoutExerciseId === e.id)
        .map((s) => ({
          id: s.id,
          type: s.type,
          weight: s.weight,
          reps: s.reps,
          repsRight: s.repsRight,
          duration: s.duration,
          distance: s.distance,
          rpe: s.rpe,
          note: s.note,
        })),
    })),
  };
}

/** Workout → Übungsliste für „Wiederholen“ (nichts abgehakt). `keepDetails` behält RPE und Satznotizen (Bearbeiten). */
export function detailToDraftExercises(d: WorkoutDetail, keepDetails = false): DraftExercise[] {
  return d.exercises.map((e) => ({
    key: newKey(),
    exerciseId: e.exerciseId,
    supersetGroup: e.supersetGroup,
    restSeconds: e.restSeconds,
    note: e.note,
    interval: e.interval,
    block: e.block && (keepDetails ? e.block : { ...e.block, result: null }),
    sets: e.sets.map((s) => (keepDetails ? s : withoutSetTime(s))).map((s) => ({
      key: newKey(),
      type: s.type,
      weight: s.weight,
      reps: s.reps,
      repsRight: s.repsRight,
      duration: s.duration,
      distance: s.distance,
      rpe: keepDetails ? s.rpe : null,
      note: keepDetails ? s.note : '',
      completed: false,
    })),
  }));
}

export async function deleteWorkout(id: string): Promise<void> {
  await db.delete(workouts).where(eq(workouts.id, id));
}

/**
 * Sätze vom jeweils letzten Workout pro Übung („Vorher“-Spalte).
 * Liefert Map exerciseId → Arbeitssätze in Reihenfolge.
 */
export type PreviousSet = SetValues & { type: SetType };

export async function previousSetsFor(exerciseIds: string[], excludeWorkoutId?: string): Promise<Record<string, PreviousSet[]>> {
  const ids = [...new Set(exerciseIds)];
  if (ids.length === 0) return {};
  const rows = await db
    .select({
      exerciseId: workoutExercises.exerciseId,
      wexId: workoutExercises.id,
      startedAt: workouts.startedAt,
      type: workoutSets.type,
      weight: workoutSets.weight,
      reps: workoutSets.reps,
      repsRight: workoutSets.repsRight,
      duration: workoutSets.duration,
      distance: workoutSets.distance,
      position: workoutSets.position,
    })
    .from(workoutSets)
    .innerJoin(workoutExercises, eq(workoutSets.workoutExerciseId, workoutExercises.id))
    .innerJoin(workouts, eq(workoutExercises.workoutId, workouts.id))
    .where(
      and(
        inArray(workoutExercises.exerciseId, ids),
        excludeWorkoutId ? sql`${workouts.id} != ${excludeWorkoutId}` : undefined,
      ),
    )
    .orderBy(desc(workouts.startedAt), workoutExercises.position, workoutSets.position);

  const result: Record<string, PreviousSet[]> = {};
  const chosen: Record<string, string> = {};
  for (const r of rows) {
    // Erste (= neueste) Workout-Übung pro exerciseId gewinnt.
    if (!chosen[r.exerciseId]) chosen[r.exerciseId] = r.wexId;
    if (chosen[r.exerciseId] !== r.wexId) continue;
    (result[r.exerciseId] ??= []).push({
      type: r.type,
      weight: r.weight,
      reps: r.reps,
      repsRight: r.repsRight,
      duration: r.duration,
      distance: r.distance,
    });
  }
  return result;
}

/**
 * Sätze je Übung aus dem jeweils letzten Workout dieser Routine (zum Vorausfüllen).
 * Workouts vor `since` zählen nicht: Wurde die Routine danach geändert, gelten ihre Werte.
 */
export async function lastRoutineSets(routineId: string, since: number): Promise<LastSets> {
  const rows = await db
    .select({
      workoutId: workouts.id,
      wexId: workoutExercises.id,
      exerciseId: workoutExercises.exerciseId,
      type: workoutSets.type,
      weight: workoutSets.weight,
      reps: workoutSets.reps,
      repsRight: workoutSets.repsRight,
      duration: workoutSets.duration,
      distance: workoutSets.distance,
    })
    .from(workoutSets)
    .innerJoin(workoutExercises, eq(workoutSets.workoutExerciseId, workoutExercises.id))
    .innerJoin(workouts, eq(workoutExercises.workoutId, workouts.id))
    .where(and(eq(workouts.routineId, routineId), gt(workouts.endedAt, new Date(since))))
    .orderBy(desc(workouts.startedAt), workoutExercises.position, workoutSets.position);

  const result: LastSets = {};
  const from: Record<string, { workoutId: string; wexId: string }> = {};
  for (const { workoutId, wexId, exerciseId, ...set } of rows) {
    const cur = from[exerciseId];
    if (cur && cur.workoutId !== workoutId) continue;
    if (cur?.wexId !== wexId) {
      from[exerciseId] = { workoutId, wexId };
      (result[exerciseId] ??= []).push([]);
    }
    result[exerciseId].at(-1)!.push(set);
  }
  return result;
}

/** Nur die Startzeiten aller Workouts (leichtgewichtig, z. B. für Trainingsfrequenz-Gewohnheiten). */
export const workoutStartsQuery = () => db.select({ startedAt: workouts.startedAt }).from(workouts);

/** Welche Übungen kommen in welchem Workout vor? (für die Suche im Verlauf) */
export const workoutExerciseIdsQuery = () =>
  db.select({ workoutId: workoutExercises.workoutId, exerciseId: workoutExercises.exerciseId }).from(workoutExercises).orderBy(asc(workoutExercises.position));

/** Sätze ab einem Zeitpunkt, nur was für die Zählung je Muskelgruppe nötig ist. */
export const setsSinceQuery = (since: number) =>
  db
    .select({ exerciseId: workoutExercises.exerciseId, type: workoutSets.type })
    .from(workoutSets)
    .innerJoin(workoutExercises, eq(workoutSets.workoutExerciseId, workoutExercises.id))
    .innerJoin(workouts, eq(workoutExercises.workoutId, workouts.id))
    .where(gte(workouts.startedAt, new Date(since)));
