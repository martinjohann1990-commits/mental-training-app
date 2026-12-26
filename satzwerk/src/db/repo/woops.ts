import { asc, eq, isNotNull } from 'drizzle-orm';

import { planSentence, validateWoop, type WoopInput, type WoopOutcome } from '@/domain/woop';
import { newId } from '@/lib/id';
import { cancelReminder, scheduleDailyReminder } from '@/lib/rest-alerts';

import { db } from '../client';
import { woopLogs, woops } from '../schema';

export const allWoopsQuery = () => db.select().from(woops).orderBy(asc(woops.createdAt));
export const allWoopLogsQuery = () => db.select().from(woopLogs);

const normalize = (w: WoopInput): WoopInput => ({
  wish: w.wish.trim(),
  outcome: w.outcome.trim(),
  obstacle: w.obstacle.trim(),
  whenText: w.whenText.trim(),
  thenText: w.thenText.trim(),
  reminderTime: w.reminderTime || null,
});

async function reschedule(id: string, w: Pick<WoopInput, 'wish' | 'whenText' | 'thenText'>, time: string | null, old: string | null) {
  await cancelReminder(old);
  const nid = time ? await scheduleDailyReminder(w.wish, planSentence(w.whenText, w.thenText), time) : null;
  await db.update(woops).set({ reminderNotificationId: nid }).where(eq(woops.id, id));
}

/** Legt einen Plan an oder ändert ihn. Liefert die ID. */
export async function saveWoop(id: string | null, input: WoopInput): Promise<string> {
  const error = validateWoop(input);
  if (error) throw new Error(error);
  const w = normalize(input);
  const now = new Date();
  if (id) {
    const [old] = await db.select().from(woops).where(eq(woops.id, id));
    await db.update(woops).set({ ...w, updatedAt: now }).where(eq(woops.id, id));
    await reschedule(id, w, old?.doneAt ? null : w.reminderTime, old?.reminderNotificationId ?? null);
    return id;
  }
  const created = newId('wo_');
  await db.insert(woops).values({ id: created, ...w, createdAt: now, updatedAt: now });
  await reschedule(created, w, w.reminderTime, null);
  return created;
}

/** Abschließen (Erinnerung endet) oder wieder aufnehmen. */
export async function setWoopDone(id: string, done: boolean): Promise<void> {
  const [w] = await db.select().from(woops).where(eq(woops.id, id));
  if (!w) return;
  await db.update(woops).set({ doneAt: done ? new Date() : null, updatedAt: new Date() }).where(eq(woops.id, id));
  await reschedule(id, w, done ? null : w.reminderTime, w.reminderNotificationId);
}

export async function deleteWoop(id: string): Promise<void> {
  const [w] = await db.select().from(woops).where(eq(woops.id, id));
  await cancelReminder(w?.reminderNotificationId);
  await db.delete(woops).where(eq(woops.id, id));
}

/** Tageseintrag ergänzen: Übung gemacht und/oder ob der Plan genutzt wurde. */
export async function logWoop(woopId: string, day: string, patch: { practiced?: boolean; outcome?: WoopOutcome | null }): Promise<void> {
  const now = new Date();
  await db
    .insert(woopLogs)
    .values({ id: newId('wl_'), woopId, day, practiced: patch.practiced ?? false, outcome: patch.outcome ?? null, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: [woopLogs.woopId, woopLogs.day], set: { ...patch, updatedAt: now } });
}

/** Nach dem Wiederherstellen: Erinnerungen auf diesem Gerät neu planen. */
export async function rescheduleWoopReminders(): Promise<void> {
  for (const w of await db.select().from(woops).where(isNotNull(woops.reminderTime))) {
    if (!w.doneAt) await reschedule(w.id, w, w.reminderTime, null);
  }
}
