import { View } from 'react-native';

import type { RoutineDiff } from '@/domain/routine-diff';
import { spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { Sheet } from '../sheet';
import { AppText, Button, Icon, type IconName } from '../ui';

/** Lesbare Liste dessen, was im Workout anders war als in der Routine. */
export function describeDiff(d: RoutineDiff, nameOf: (id: string) => string): { icon: IconName; text: string }[] {
  return [
    ...d.added.map((id) => ({ icon: 'plus-circle-outline' as const, text: `${nameOf(id)} hinzugefügt` })),
    ...d.removed.map((id) => ({ icon: 'minus-circle-outline' as const, text: `${nameOf(id)} entfernt` })),
    ...d.sets.map((s) => ({ icon: 'format-list-numbered' as const, text: s.from === s.to ? `${nameOf(s.exerciseId)}: Satztypen geändert` : `${nameOf(s.exerciseId)}: ${s.from} → ${s.to} Sätze` })),
    ...(d.reordered ? [{ icon: 'sort' as const, text: 'Reihenfolge geändert' }] : []),
    ...d.settings.map((id) => ({ icon: 'tune-variant' as const, text: `${nameOf(id)}: Pause, Notiz oder Supersatz geändert` })),
    ...(d.values.length ? [{ icon: 'weight-kilogram' as const, text: `Neue Gewichte/Wdh. bei ${d.values.length} ${d.values.length === 1 ? 'Übung' : 'Übungen'}` }] : []),
  ];
}

/** Rückfrage nach dem Workout: Routine mit den Änderungen überschreiben? */
export function RoutineUpdateSheet({
  visible,
  onClose,
  routineName,
  changes,
  onOverwrite,
  onKeep,
  onSaveAsNew,
}: {
  visible: boolean;
  onClose: () => void;
  routineName: string;
  changes: { icon: IconName; text: string }[];
  onOverwrite: () => void;
  onKeep: () => void;
  onSaveAsNew: () => void;
}) {
  const c = useColors();
  return (
    <Sheet visible={visible} onClose={onClose} title={`„${routineName}“ überschreiben?`}>
      <AppText muted>Du hast im Workout etwas geändert:</AppText>
      <View style={{ gap: spacing.sm, marginVertical: spacing.lg }}>
        {changes.map((ch, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <Icon name={ch.icon} size={20} color={c.accent} />
            <AppText style={{ flex: 1 }}>{ch.text}</AppText>
          </View>
        ))}
      </View>
      <View style={{ gap: spacing.sm }}>
        <Button title="Routine überschreiben" icon="content-save-outline" onPress={onOverwrite} />
        <Button title="Routine so lassen" variant="secondary" onPress={onKeep} />
        <Button title="Als neue Routine speichern" variant="ghost" onPress={onSaveAsNew} />
      </View>
      <AppText variant="caption" muted style={{ textAlign: 'center', marginTop: spacing.sm }}>
        Dein Workout wird in jedem Fall gespeichert.
      </AppText>
    </Sheet>
  );
}
