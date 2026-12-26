import { useRef, useState } from 'react';
import { type GestureResponderEvent, Pressable, View } from 'react-native';

import { tapFeedback } from '@/lib/rest-alerts';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { AppText, Icon } from './ui';

const ROW = 58;

export type DragItem = {
  key: string;
  title: string;
  subtitle?: string;
  /** Feste Zwischenüberschrift, lässt sich nicht ziehen. */
  header?: boolean;
};

/** Liste zum Sortieren am Griff. Mit `onRemove` zusätzlich mit Papierkorb. */
export function DragList({ items, onMove, onRemove }: { items: DragItem[]; onMove: (from: number, to: number) => void; onRemove?: (key: string) => void }) {
  const c = useColors();
  const [drag, setDrag] = useState<{ from: number; dy: number } | null>(null);
  const startY = useRef(0);
  const clamp = (i: number) => Math.max(items[0]?.header ? 1 : 0, Math.min(items.length - 1, i));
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
    <View>
      {items.map((it, i) => {
        const dragging = drag?.from === i;
        const box = { height: ROW, justifyContent: 'center' as const, transform: [{ translateY: shift(i) }], zIndex: dragging ? 2 : 1 };
        if (it.header) {
          return (
            <View key={it.key} style={[box, { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-start', gap: spacing.sm, paddingBottom: spacing.sm }]}>
              <Icon name="folder-open-outline" size={18} color={c.textMuted} />
              <AppText style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
                {it.title}
              </AppText>
            </View>
          );
        }
        return (
          <View key={it.key} style={box}>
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
                onAccessibilityAction={(e) => onMove(i, clamp(i + (e.nativeEvent.actionName === 'increment' ? 1 : -1)))}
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
                  if (to !== i) onMove(i, to);
                }}
                onResponderTerminate={() => setDrag(null)}
                style={{ width: 48, height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="drag-horizontal-variant" color={c.textMuted} />
              </View>
              <View style={{ flex: 1, paddingRight: spacing.sm }}>
                <AppText style={{ fontWeight: '600' }} numberOfLines={1}>
                  {it.title}
                </AppText>
                {!!it.subtitle && (
                  <AppText variant="caption" muted numberOfLines={1}>
                    {it.subtitle}
                  </AppText>
                )}
              </View>
              {onRemove && (
                <Pressable accessibilityRole="button" accessibilityLabel={`${it.title} entfernen`} hitSlop={6} onPress={() => onRemove(it.key)} style={{ padding: spacing.md }}>
                  <Icon name="trash-can-outline" size={20} color={c.textMuted} />
                </Pressable>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}
