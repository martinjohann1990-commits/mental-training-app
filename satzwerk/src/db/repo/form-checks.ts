import { desc, eq } from 'drizzle-orm';

import type { FormResult } from '@/domain/form/analyze';
import type { FormImage } from '@/domain/form/report';
import { newId } from '@/lib/id';
import { deletePhotoFile } from '@/lib/photo-storage';

import { db } from '../client';
import { formChecks } from '../schema';

export const allFormChecksQuery = () => db.select().from(formChecks).orderBy(desc(formChecks.createdAt));

export async function saveFormCheck(exerciseId: string, result: FormResult, images: FormImage[]): Promise<string> {
  const id = newId('fc_');
  const now = new Date();
  await db.insert(formChecks).values({ id, exerciseId, result, images, createdAt: now, updatedAt: now });
  return id;
}

export async function deleteFormCheck(id: string): Promise<void> {
  const [row] = await db.select().from(formChecks).where(eq(formChecks.id, id));
  if (!row) return;
  await db.delete(formChecks).where(eq(formChecks.id, id));
  row.images.forEach((i) => deletePhotoFile(i.file));
}
