import { useRef, useState } from 'react';
import { type GestureResponderEvent, Pressable, View } from 'react-native';

import { tapFeedback } from '@/lib/rest-alerts';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { Sheet } from '../sheet';
import { AppText, Button, Icon } from '../ui';

const ROW = 58;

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
  const c = useColors();
  const [drag, setDrag] = useState<{ from: number; dy: number } | null>(null);
  const startY = useRef(0);
  const clamp = (i: number) => Math.max(0, Math.min(items.length - 1, i));
  const target = drag ? clamp(drag.from + Math.round(drag.dy / ROW)) : null;

  /** Übrige Zeilen rücken auf, damit die Lücke am Ziel sichtbar ist. */
  const shift = (i: number) => {
    if (!drag || target === null) return 0;
    if (i === drag.from) return drag.dy;
    if (i > drag.from && i <= target) return -ROW;
    if (i < drag.from && i >= target) return ROW;
    return 0;
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Übungen ordnen">
      <AppText variant="caption" muted style={{ marginBottom: spacing.sm }}>
        Am Griff ziehen, um die Reihenfolge zu ändern.
      </AppText>
      <View>
        {items.map((it, i) => {
          const dragging = drag?.from === i;
          return (
            <View
              key={it.key}
              style={{
                height: ROW,
                justifyContent: 'center',
                transform: [{ translateY: shift(i) }],
                zIndex: dragging ? 2 : 1,
              }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  height: ROW - 6,
                  borderRadius: radius.md,
                  backgroundColor: dragging ? c.accentMuted : c.surfaceAlt,
                  borderWidth: 1,
                  borderColor: dragging ? c.accent : 'transparent',
                }}>
                <View
                  accessible
                  accessibilityRole="adjustable"
                  accessibilityLabel={`${it.title} verschieben, Position ${i + 1} von ${items.length}`}
                  accessibilityActions={[{ name: 'decrement', label: 'Nach oben' }, { name: 'increment', label: 'Nach unten' }]}
                  onAccessibilityAction={(e) => onMove(it.key, clamp(i + (e.nativeEvent.actionName === 'increment' ? 1 : -1)))}
                  onStartShouldSetResponder={() => true}
                  onResponderTerminationRequest={() => false}
                  onResponderGrant={(e: GestureResponderEvent) => {
                    startY.current = e.nativeEvent.pageY;
                    tapFeedback();
                    setDrag({ from: i, dy: 0 });
                  }}
                  onResponderMove={(e: GestureResponderEvent) => setDrag({ from: i, dy: e.nativeEvent.pageY - startY.current })}
                  onResponderRelease={(e: GestureResponderEvent) => {
                    const to = clamp(i + Math.round((e.nativeEvent.pageY - startY.current) / ROW));
                    setDrag(null);
                    if (to !== i) onMove(it.key, to);
                  }}
                  onResponderTerminate={() => setDrag(null)}
                  style={{ width: 48, height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="drag-horizontal-variant" color={c.textMuted} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontWeight: '600' }} numberOfLines={1}>
                    {it.title}
                  </AppText>
                  <AppText variant="caption" muted numberOfLines={1}>
                    {it.tag ? `${it.tag} · ` : ''}
                    {it.subtitle}
                  </AppText>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`${it.title} entfernen`} hitSlop={6} onPress={() => onRemove(it.key)} style={{ padding: spacing.md }}>
                  <Icon name="trash-can-outline" size={20} color={c.textMuted} />
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
      <View style={{ marginTop: spacing.md }}>
        <Button title="Fertig" onPress={onClose} />
      </View>
    </Sheet>
  );
}
