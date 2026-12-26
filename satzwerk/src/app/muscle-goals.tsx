import { ScrollView, View } from 'react-native';

import { GoalBar } from '@/components/muscle-goals';
import { AppText, Card, Chip, ChipRow, Divider, SectionHeader, Stepper } from '@/components/ui';
import { type Muscle, MUSCLES } from '@/domain/catalog';
import { MAIN_MUSCLES, MAX_MUSCLE_GOAL, MUSCLE_GOAL_PRESETS, type MuscleGoals, OTHER_MUSCLES, presetGoals, withMuscleGoal } from '@/domain/muscle-goals';
import { formatSets } from '@/domain/units';
import { useMuscleWeek } from '@/hooks/use-muscle-week';
import { useToday } from '@/hooks/use-today';
import { useSettings } from '@/stores/settings';
import { showSnack } from '@/stores/snackbar';
import { spacing } from '@/theme/colors';

export default function MuscleGoalsScreen() {
  const goals = useSettings((s) => s.muscleGoals);
  const setGoals = useSettings((s) => s.setMuscleGoals);
  const { sets } = useMuscleWeek(useToday());

  const replace = (next: MuscleGoals, text: string) => {
    const before = goals;
    setGoals(next);
    showSnack(text, { label: 'Rückgängig', onPress: () => setGoals(before) });
  };
  const isPreset = (n: number) => MAIN_MUSCLES.every((m) => goals[m] === n) && OTHER_MUSCLES.every((m) => !goals[m]);

  const list = (muscles: Muscle[]) => (
    <Card style={{ paddingVertical: spacing.xs }}>
      {muscles.map((m, i) => {
        const goal = goals[m] ?? 0;
        const n = sets.get(m) ?? 0;
        return (
          <View key={m}>
            {i > 0 && <Divider />}
            <View style={{ paddingVertical: spacing.md, gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontWeight: '600' }}>{MUSCLES[m]}</AppText>
                  <AppText variant="caption" muted>
                    Diese Woche {formatSets(n)}
                    {goal === 0 ? ' · kein Ziel' : n >= goal ? ' · geschafft ✓' : ''}
                  </AppText>
                </View>
                <Stepper value={goal} max={MAX_MUSCLE_GOAL} onChange={(v) => setGoals(withMuscleGoal(goals, m, v))} label={`Ziel ${MUSCLES[m]}`} />
              </View>
              {goal > 0 && <GoalBar sets={n} goal={goal} />}
            </View>
          </View>
        );
      })}
    </Card>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 96 }}>
      <AppText muted>Wie viele Arbeitssätze willst du pro Woche je Muskelgruppe schaffen? Gezählt wird von Montag bis Sonntag.</AppText>
      <Card>
        <AppText style={{ fontWeight: '700' }}>Vorschlag für alle großen Gruppen</AppText>
        <ChipRow>
          {MUSCLE_GOAL_PRESETS.map((p) => (
            <Chip key={p.key} label={p.label} selected={isPreset(p.sets)} onPress={() => replace(presetGoals(p.sets), `${p.sets} Sätze je Muskelgruppe eingestellt`)} />
          ))}
          {Object.keys(goals).length > 0 && <Chip label="Keine Ziele" onPress={() => replace({}, 'Wochenziele entfernt')} />}
        </ChipRow>
        <AppText variant="caption" muted>
          Der Hauptmuskel einer Übung zählt 1 Satz, Hilfsmuskeln je ½. Aufwärmsätze zählen nicht.
        </AppText>
      </Card>
      {list(MAIN_MUSCLES)}
      <SectionHeader>Weitere</SectionHeader>
      {list(OTHER_MUSCLES)}
    </ScrollView>
  );
}
