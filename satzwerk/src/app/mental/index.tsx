import { router } from 'expo-router';
import { ScrollView } from 'react-native';

import { AppText, Button, EmptyState, SectionHeader } from '@/components/ui';
import { WoopCard } from '@/components/woop-card';
import { useWoops } from '@/hooks/use-woops';
import { spacing } from '@/theme/colors';

export default function MentalScreen() {
  const { woops, loaded } = useWoops();
  if (!loaded) return null;
  const open = woops.filter((w) => !w.doneAt);
  const done = woops.filter((w) => w.doneAt);
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
      <AppText muted>WOOP steht für Wish, Outcome, Obstacle, Plan: Du stellst dir dein Ziel vor, dann das, was dich in dir aufhält, und legst fest, was du in diesem Moment tust.</AppText>
      <Button title="Neuer WOOP" icon="plus" onPress={() => router.push('/mental/edit')} />
      {woops.length === 0 && <EmptyState icon="head-heart-outline" title="Noch kein Mentaltraining" text="Nimm dir 5 Minuten Ruhe für das erste Mal." />}
      {open.map((w) => (
        <WoopCard key={w.id} w={w} />
      ))}
      {done.length > 0 && <SectionHeader>Abgeschlossen</SectionHeader>}
      {done.map((w) => (
        <WoopCard key={w.id} w={w} />
      ))}
    </ScrollView>
  );
}
