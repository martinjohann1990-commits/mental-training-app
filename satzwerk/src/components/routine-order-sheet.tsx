import { useRef, useState } from 'react';
import { View } from 'react-native';

import { saveFolderOrder, saveRoutineOrder } from '@/db/repo/routines';
import type { RoutineFolderRow, RoutineRow } from '@/db/schema';
import { moveItem, orderRows, placementsFrom } from '@/domain/routine-order';
import { notify } from '@/lib/confirm';
import { spacing } from '@/theme/colors';

import { DragList } from './drag-list';
import { Sheet } from './sheet';
import { AppText, Button, Segmented } from './ui';

/** Routinen (auch zwischen Ordnern) und Ordner per Ziehen ordnen. Beim Öffnen neu einhängen. */
export function RoutineOrderSheet({ folders: initialFolders, routines: initialRoutines, onClose }: { folders: RoutineFolderRow[]; routines: RoutineRow[]; onClose: () => void }) {
  const [tab, setTab] = useState<'routines' | 'folders'>('routines');
  const [folders, setFolders] = useState(() => initialFolders.map((f) => ({ id: f.id, name: f.name })));
  const [routines, setRoutines] = useState(() => initialRoutines.map((r) => ({ id: r.id, name: r.name, folderId: r.folderId })));
  // Speichervorgänge nacheinander, damit schnelle Züge sich nicht überholen.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const save = (fn: () => Promise<void>) => {
    queue.current = queue.current.then(fn).catch((e: unknown) => notify('Speichern fehlgeschlagen', e instanceof Error ? e.message : 'Unbekannter Fehler'));
  };
  const rows = orderRows(folders, routines);

  const moveRoutine = (from: number, to: number) => {
    const placed = placementsFrom(moveItem(rows, from, to));
    const names = new Map(routines.map((r) => [r.id, r.name]));
    setRoutines(placed.map((p) => ({ ...p, name: names.get(p.id) ?? '' })));
    save(() => saveRoutineOrder(placed));
  };
  const moveFolder = (from: number, to: number) => {
    const next = moveItem(folders, from, to);
    setFolders(next);
    save(() => saveFolderOrder(next.map((f) => f.id)));
  };

  return (
    <Sheet visible onClose={onClose} title="Reihenfolge ändern">
      {folders.length > 1 && (
        <Segmented
          options={[
            { value: 'routines', label: 'Routinen' },
            { value: 'folders', label: 'Ordner' },
          ]}
          value={tab}
          onChange={setTab}
        />
      )}
      <AppText variant="caption" muted style={{ marginVertical: spacing.sm }}>
        {tab === 'folders' ? 'Am Griff ziehen, um die Ordner zu sortieren.' : folders.length > 0 ? 'Am Griff ziehen – auch in einen anderen Ordner.' : 'Am Griff ziehen, um die Routinen zu sortieren.'}
      </AppText>
      {tab === 'folders' ? (
        <DragList items={folders.map((f) => ({ key: f.id, title: f.name }))} onMove={moveFolder} />
      ) : (
        <DragList items={rows.map((r) => ({ key: `${r.kind}-${r.id ?? 'none'}`, title: r.name, header: r.kind === 'folder' }))} onMove={moveRoutine} />
      )}
      <View style={{ marginTop: spacing.md }}>
        <Button title="Fertig" onPress={onClose} />
      </View>
    </Sheet>
  );
}
