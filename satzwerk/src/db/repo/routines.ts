import { asc, eq, isNotNull, max } from 'drizzle-orm';

import { newId } from '@/lib/id';

import { db } from '../client';
import { type RoutineExercise, routineFolders, routines, workouts } from '../schema';

export const allRoutinesQuery = () => db.select().from(routines).orderBy(asc(routines.sort), asc(routines.createdAt));
export const allFoldersQuery = () => db.select().from(routineFolders).orderBy(asc(routineFolders.sort), asc(routineFolders.createdAt));

export type RoutineInput = {
  name: string;
  notes: string;
  folderId: string | null;
  exercises: RoutineExercise[];
  source?: string | null;
};

export async function createRoutine(input: RoutineInput): Promise<string> {
  const id = newId('rt_');
  const now = new Date();
  await db.insert(routines).values({
    id,
    name: input.name.trim() || 'Neue Routine',
    notes: input.notes.trim(),
    folderId: input.folderId,
    exercises: input.exercises,
    source: input.source ?? null,
    sort: now.getTime(),
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

export async function updateRoutine(id: string, input: RoutineInput): Promise<void> {
  // `updatedAt` steht für geänderte Vorgaben: Danach gelten beim Start die Routinen-Werte statt der letzten
  // (siehe lastRoutineSets). Umbenennen oder Verschieben zählt nicht.
  const before = await getRoutine(id);
  const changed = JSON.stringify(before?.exercises) !== JSON.stringify(input.exercises);
  await db
    .update(routines)
    .set({
      name: input.name.trim() || 'Routine',
      notes: input.notes.trim(),
      folderId: input.folderId,
      exercises: input.exercises,
      ...(changed && { updatedAt: new Date() }),
    })
    .where(eq(routines.id, id));
}

/** Nur die Übungen einer Routine überschreiben (Name, Ordner und Notizen bleiben). */
export async function updateRoutineExercises(id: string, exercises: RoutineExercise[]): Promise<void> {
  await db.update(routines).set({ exercises, updatedAt: new Date() }).where(eq(routines.id, id));
}

/** Wann wurde jede Routine zuletzt trainiert? */
export const lastRoutineUseQuery = () =>
  db.select({ routineId: workouts.routineId, lastAt: max(workouts.startedAt) }).from(workouts).where(isNotNull(workouts.routineId)).groupBy(workouts.routineId);

export async function getRoutine(id: string) {
  const [r] = await db.select().from(routines).where(eq(routines.id, id));
  return r ?? null;
}

export async function duplicateRoutine(id: string): Promise<string | null> {
  const r = await getRoutine(id);
  if (!r) return null;
  return createRoutine({ name: `${r.name} (Kopie)`, notes: r.notes, folderId: r.folderId, exercises: r.exercises });
}

export async function moveRoutineToFolder(id: string, folderId: string | null): Promise<void> {
  await db.update(routines).set({ folderId }).where(eq(routines.id, id));
}

export async function deleteRoutine(id: string): Promise<void> {
  await db.delete(routines).where(eq(routines.id, id));
}

export async function createFolder(name: string): Promise<string> {
  const id = newId('fd_');
  const now = new Date();
  await db.insert(routineFolders).values({ id, name: name.trim() || 'Ordner', sort: now.getTime(), createdAt: now, updatedAt: now });
  return id;
}

export async function renameFolder(id: string, name: string): Promise<void> {
  await db.update(routineFolders).set({ name: name.trim() || 'Ordner', updatedAt: new Date() }).where(eq(routineFolders.id, id));
}

/** Routinen im Ordner bleiben erhalten (folder_id wird per FK auf NULL gesetzt). */
export async function deleteFolder(id: string): Promise<void> {
  await db.delete(routineFolders).where(eq(routineFolders.id, id));
}

/** Reihenfolge (und Ordner) aller Routinen speichern. Zählt nicht als geänderte Vorgabe. */
export async function saveRoutineOrder(list: { id: string; folderId: string | null }[]): Promise<void> {
  await db.transaction(async (tx) => {
    for (const [sort, r] of list.entries()) await tx.update(routines).set({ sort, folderId: r.folderId }).where(eq(routines.id, r.id));
  });
}

export async function saveFolderOrder(ids: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    for (const [sort, id] of ids.entries()) await tx.update(routineFolders).set({ sort }).where(eq(routineFolders.id, id));
  });
}
