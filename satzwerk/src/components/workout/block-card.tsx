import type { ReactNode } from 'react';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ExerciseRow } from '@/db/schema';
import { BLOCK_KINDS, describeResult, describeTimer } from '@/domain/block';
import { formatDistance } from '@/domain/cardio';
import { formatDuration, formatWeight, type Unit } from '@/domain/units';
import { type DraftExercise, type DraftSet, fieldsFor, type WorkoutBlock } from '@/domain/workout';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { BLOCK_ICONS } from '../icons';
import { AppText, Button, Icon } from '../ui';
import type { CardMode } from './exercise-card';

/** Vorgabe ohne Gewicht: „10 Wdh.“, „8 je Seite“, „0:40“, „400 m“. */
export function describeTarget(s: DraftSet | undefined, exerciseId: string): string {
  if (!s) return '';
  if (s.repsRight) return s.reps === s.repsRight ? `${s.reps} je Seite` : `L${s.reps ?? 0} R${s.repsRight}`;
  if (s.reps) return `${s.reps} Wdh.`;
  return [s.distance ? formatDistance(s.distance, exerciseId) : '', s.duration ? formatDuration(s.duration) : ''].filter(Boolean).join(' · ');
}

type Props = {
  mode: CardMode;
  block: WorkoutBlock;
  exercises: DraftExercise[];
  infoOf: (exerciseId: string) => ExerciseRow | undefined;
  unit: Unit;
  onStart?: () => void;
  onCompleteAll?: () => void;
  onToggleSet?: (exKey: string, setKey: string) => void;
  onPickWeight: (exKey: string) => void;
  onRemove: () => void;
  /** Die einzelnen Übungskarten zum Bearbeiten. */
  children: ReactNode;
};

/** Warm-up, Finisher oder Zirkel als eine kompakte Karte; aufgeklappt mit allen Übungskarten. */
export function BlockCard({ mode, block, exercises, infoOf, unit, onStart, onCompleteAll, onToggleSet, onPickWeight, onRemove, children }: Props) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const remaining = exercises.some((e) => e.sets.some((s) => !s.completed));
  const done = mode === 'workout' && !remaining;

  return (
    <View style={{ gap: spacing.md }}>
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: done ? c.success : c.accent }]}>
        <View style={styles.header}>
          <View style={[styles.tile, { backgroundColor: done ? c.successMuted : c.accentMuted }]}>
            <Icon name={done ? 'check-bold' : BLOCK_ICONS[block.kind]} size={20} color={done ? c.success : c.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" accent style={{ fontWeight: '800' }}>
              {BLOCK_KINDS[block.kind]}
            </AppText>
            <AppText variant="heading" numberOfLines={2}>
              {block.name}
            </AppText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`${block.name} entfernen`} hitSlop={6} onPress={onRemove} style={{ padding: 8 }}>
            <Icon name="close" color={c.textMuted} />
          </Pressable>
        </View>
        <AppText variant="caption" muted>
          {describeTimer(block.timer, exercises)}
        </AppText>
        {block.result && <AppText style={{ fontWeight: '700' }}>⏱ {describeResult(block.result)}</AppText>}

        {!open &&
          exercises.map((e) => {
            const info = infoOf(e.exerciseId);
            const name = info?.name ?? 'Übung';
            const next = e.sets.find((s) => !s.completed);
            const last = e.sets[e.sets.length - 1];
            const count = e.sets.filter((s) => s.completed).length;
            const weight = (next ?? last)?.weight ?? null;
            const loadable = !!info && info.loggingType !== 'bodyweight_reps' && fieldsFor(info.loggingType).includes('weight') && info.equipment.length > 0;
            return (
              <View key={e.key} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontWeight: '600' }} numberOfLines={2}>
                    {name}
                  </AppText>
                  <AppText variant="caption" muted>
                    {[describeTarget(next ?? last, e.exerciseId), mode === 'workout' && e.sets.length > 1 ? `${count}/${e.sets.length}` : '', e.note].filter(Boolean).join(' · ')}
                  </AppText>
                </View>
                {loadable && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Gewicht für ${name} wählen`}
                    hitSlop={4}
                    onPress={() => onPickWeight(e.key)}
                    style={[styles.pill, { backgroundColor: c.surfaceAlt }]}>
                    <AppText variant="caption" muted={weight === null} style={{ fontWeight: '700' }}>
                      {weight === null ? 'Gewicht' : formatWeight(weight, unit)}
                    </AppText>
                  </Pressable>
                )}
                {onToggleSet && last && (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: !next }}
                    accessibilityLabel={`${name} abhaken`}
                    onPress={() => onToggleSet(e.key, (next ?? last).key)}
                    style={[styles.check, { backgroundColor: next ? c.surfaceAlt : c.success }]}>
                    <Icon name="check-bold" size={18} color={next ? c.textMuted : c.background} />
                  </Pressable>
                )}
              </View>
            );
          })}

        {onStart && remaining && <Button title={block.timer?.mode === 'guided' || !block.timer ? 'Geführt starten' : 'Uhr starten'} icon="play" small onPress={onStart} />}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button title={open ? 'Zuklappen' : 'Bearbeiten'} icon={open ? 'chevron-up' : 'pencil-outline'} variant="secondary" small style={{ flex: 1 }} onPress={() => setOpen(!open)} />
          {onCompleteAll && remaining && <Button title="Alles abhaken" variant="secondary" small style={{ flex: 1 }} onPress={onCompleteAll} />}
        </View>
      </View>
      {open && children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, borderWidth: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tile: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  pill: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.pill },
  check: { width: 40, height: 38, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
