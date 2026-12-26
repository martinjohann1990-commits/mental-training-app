import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { AppText, Button, Card, Chip, ChipRow, EmptyState, SectionHeader } from '@/components/ui';
import { deleteWoop, logWoop, setWoopDone } from '@/db/repo/woops';
import { planSentence, type WoopOutcome, woopStats } from '@/domain/woop';
import { useWoops } from '@/hooks/use-woops';
import { confirmAction } from '@/lib/confirm';
import { goBack } from '@/lib/navigation';
import { spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

const OUTCOMES: { value: WoopOutcome; label: string }[] = [
  { value: 'used', label: 'Plan genutzt' },
  { value: 'missed', label: 'Nicht geschafft' },
  { value: 'none', label: 'Kam nicht vor' },
];

export default function WoopScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { woops, day, loaded } = useWoops();
  const w = woops.find((x) => x.id === id);
  if (!loaded) return null;
  if (!w) return <EmptyState icon="alert-circle-outline" title="Nicht gefunden" />;
  const stats = woopStats(w.logs);
  const today = w.today?.outcome ?? null;

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Mentaltraining' }} />
      <AppText variant="title">{w.wish}</AppText>
      <Card style={{ borderColor: c.accent }}>
        <AppText variant="label" accent>
          Dein Plan
        </AppText>
        <AppText variant="heading">{planSentence(w.whenText, w.thenText)}</AppText>
      </Card>
      {!w.doneAt && (
        <>
          <Button title={w.today?.practiced ? 'Nochmal vorstellen' : 'Jetzt vorstellen · 2 min'} icon="head-heart-outline" onPress={() => router.push({ pathname: '/mental/practice', params: { id: w.id } })} />
          <SectionHeader>Tauchte das Hindernis heute auf?</SectionHeader>
          <ChipRow>
            {OUTCOMES.map((o) => (
              <Chip key={o.value} label={o.label} selected={today === o.value} onPress={() => void logWoop(w.id, day, { outcome: today === o.value ? null : o.value })} />
            ))}
          </ChipRow>
          {today === 'missed' && <AppText muted>Das gehört dazu. Vielleicht passt eine kleinere Handlung besser zu dem Moment. Du kannst den Plan unten anpassen.</AppText>}
        </>
      )}
      <Card>
        <AppText variant="label" muted>
          Das Schönste daran
        </AppText>
        <AppText>{w.outcome}</AppText>
        <AppText variant="label" muted style={{ marginTop: spacing.sm }}>
          Hindernis
        </AppText>
        <AppText>{w.obstacle}</AppText>
      </Card>
      {(stats.practiced > 0 || stats.faced > 0) && (
        <AppText muted>
          {[
            stats.practiced > 0 ? `An ${stats.practiced} ${stats.practiced === 1 ? 'Tag' : 'Tagen'} vorgestellt` : null,
            stats.faced > 0 ? `Plan ${stats.used} von ${stats.faced} Mal genutzt` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
      )}
      <View style={{ gap: spacing.sm }}>
        <Button title="Bearbeiten" icon="pencil-outline" variant="secondary" onPress={() => router.push({ pathname: '/mental/edit', params: { id: w.id } })} />
        <Button title={w.doneAt ? 'Wieder aufnehmen' : 'Abschließen'} icon={w.doneAt ? 'restore' : 'check'} variant="secondary" onPress={() => void setWoopDone(w.id, !w.doneAt)} />
        <Button
          title="Löschen"
          icon="trash-can-outline"
          variant="danger"
          onPress={() =>
            confirmAction('Mentaltraining löschen?', `„${w.wish}“ und alle Einträge dazu werden gelöscht.`, 'Löschen', () => {
              goBack('/mental');
              void deleteWoop(w.id);
            })
          }
        />
      </View>
    </ScrollView>
  );
}
