import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { MUSCLES } from '@/domain/catalog';
import { mostBehind, type MuscleGoalRow } from '@/domain/muscle-goals';
import { formatNumber } from '@/domain/units';
import { spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { AppText, Card, Icon } from './ui';

const num = (n: number) => formatNumber(n, n % 1 ? 1 : 0);

export function GoalBar({ sets, goal }: { sets: number; goal: number }) {
  const c = useColors();
  const done = goal > 0 && sets >= goal;
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
      <View style={{ width: `${goal > 0 ? Math.min(100, (sets / goal) * 100) : 0}%`, height: 8, borderRadius: 4, backgroundColor: done ? c.success : c.accent }} />
    </View>
  );
}

function GoalLine({ row }: { row: MuscleGoalRow }) {
  const c = useColors();
  return (
    <View accessible accessibilityLabel={`${MUSCLES[row.muscle]}: ${num(row.sets)} von ${row.goal} Sätzen${row.done ? ', erreicht' : ''}`} style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <AppText variant="caption">{MUSCLES[row.muscle]}</AppText>
        <AppText variant="caption" muted={!row.done} style={[{ fontVariant: ['tabular-nums'] }, row.done && { color: c.success }]}>
          {row.done ? '✓ ' : ''}
          {num(row.sets)} / {row.goal}
        </AppText>
      </View>
      <GoalBar sets={row.sets} goal={row.goal} />
    </View>
  );
}

/** Wochenziele: alle Gruppen oder (kompakt) nur die mit dem größten Rückstand. */
export function MuscleGoalsCard({ rows, compact }: { rows: MuscleGoalRow[]; compact?: boolean }) {
  const c = useColors();
  const done = rows.filter((r) => r.done).length;
  const shown = compact ? mostBehind(rows, 3) : rows;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Wochenziele Muskelgruppen, ${done} von ${rows.length} erreicht`} onPress={() => router.push('/muscle-goals')} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText style={{ fontWeight: '700', flex: 1 }}>{done === rows.length ? 'Alle Wochenziele erreicht 🎉' : `${done} von ${rows.length} Muskelgruppen geschafft`}</AppText>
          <Icon name="chevron-right" size={20} color={c.textMuted} />
        </View>
        {compact && shown.length > 0 && (
          <AppText variant="caption" muted>
            Hier fehlt am meisten:
          </AppText>
        )}
        {shown.map((r) => (
          <GoalLine key={r.muscle} row={r} />
        ))}
      </Card>
    </Pressable>
  );
}
