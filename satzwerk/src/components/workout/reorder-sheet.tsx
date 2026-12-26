import { View } from 'react-native';

import { spacing } from '@/theme/colors';

import { DragList } from '../drag-list';
import { Sheet } from '../sheet';
import { AppText, Button } from '../ui';

export type ReorderItem = { key: string; title: string; subtitle: string; tag: string | null };

/** Übersicht aller Übungen: am Griff ziehen zum Sortieren, Papierkorb zum Entfernen. */
export function ReorderSheet({
  visible,
  onClose,
  items,
  onMove,
  onRemove,
}: {
  visible: boolean;
  onClose: () => void;
  items: ReorderItem[];
  onMove: (key: string, to: number) => void;
  onRemove: (key: string) => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Übungen ordnen">
      <AppText variant="caption" muted style={{ marginBottom: spacing.sm }}>
        Am Griff ziehen, um die Reihenfolge zu ändern.
      </AppText>
      <DragList
        items={items.map((it) => ({ key: it.key, title: it.title, subtitle: it.tag ? `${it.tag} · ${it.subtitle}` : it.subtitle }))}
        onMove={(from, to) => onMove(items[from].key, to)}
        onRemove={onRemove}
      />
      <View style={{ marginTop: spacing.md }}>
        <Button title="Fertig" onPress={onClose} />
      </View>
    </Sheet>
  );
}
