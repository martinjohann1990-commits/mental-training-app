/** Reihenfolge von Ordnern und Routinen auf der Startseite. Rein und testbar. */

type RoutineLite = { id: string; name: string; folderId: string | null };
type FolderLite = { id: string; name: string };

export type OrderRow =
  | { kind: 'folder'; id: string | null; name: string }
  | { kind: 'routine'; id: string; name: string };

/** Flache Liste: Ordnerzeile, darunter ihre Routinen; Routinen ohne Ordner stehen am Ende. */
export function orderRows(folders: FolderLite[], routines: RoutineLite[]): OrderRow[] {
  const known = new Set(folders.map((f) => f.id));
  const of = (id: string | null): OrderRow[] =>
    routines.filter((r) => (r.folderId && known.has(r.folderId) ? r.folderId : null) === id).map((r) => ({ kind: 'routine', id: r.id, name: r.name }));
  if (folders.length === 0) return of(null);
  return [
    ...folders.flatMap((f): OrderRow[] => [{ kind: 'folder', id: f.id, name: f.name }, ...of(f.id)]),
    { kind: 'folder', id: null, name: 'Ohne Ordner' },
    ...of(null),
  ];
}

/** Element innerhalb einer Liste verschieben. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const out = [...list];
  const [item] = out.splice(from, 1);
  if (item === undefined) return list;
  out.splice(Math.max(0, Math.min(out.length, to)), 0, item);
  return out;
}

/** Routinen in neuer Reihenfolge; der Ordner ergibt sich aus der nächsten Ordnerzeile darüber. */
export function placementsFrom(rows: OrderRow[]): { id: string; folderId: string | null }[] {
  let folderId = rows.find((r) => r.kind === 'folder')?.id ?? null;
  const out: { id: string; folderId: string | null }[] = [];
  for (const r of rows) {
    if (r.kind === 'folder') folderId = r.id;
    else out.push({ id: r.id, folderId });
  }
  return out;
}
