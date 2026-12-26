import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { ExercisePicker } from '@/components/exercise-picker';
import { FormCheckList } from '@/components/form-check-list';
import { AppText, Button, EmptyState, SectionHeader } from '@/components/ui';
import { allFormChecksQuery } from '@/db/repo/form-checks';
import { PROFILE_BY_EXERCISE } from '@/domain/form/profiles';
import { useExerciseMap } from '@/hooks/use-exercise-map';
import { spacing } from '@/theme/colors';

export default function FormChecksScreen() {
  const { data: checks, updatedAt } = useLiveQuery(allFormChecksQuery());
  const map = useExerciseMap();
  const [picking, setPicking] = useState(false);
  const unsupported = [...map.values()].filter((e) => !e.isCustom && !PROFILE_BY_EXERCISE.has(e.id)).map((e) => e.id);
  if (!updatedAt) return null;
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
      <AppText muted>Film dich bei einer Übung. Die App erkennt deine Wiederholungen und zeigt, was du verbessern kannst. Das Video verlässt dein Handy nicht.</AppText>
      <Button title="Übung wählen und filmen" icon="video-outline" onPress={() => setPicking(true)} />
      {checks.length === 0 ? (
        <EmptyState icon="human-male-board" title="Noch kein Technik-Check" text="Geht z. B. mit Kniebeuge, Kreuzheben, Swing, Drücken, Rudern und Liegestütz." />
      ) : (
        <>
          <SectionHeader>Bisherige Checks</SectionHeader>
          <FormCheckList checks={checks} nameOf={(id) => map.get(id)?.name ?? 'Übung'} />
        </>
      )}
      <ExercisePicker
        visible={picking}
        title="Welche Übung?"
        excludeIds={unsupported}
        onClose={() => setPicking(false)}
        onPick={(exerciseId) => {
          setPicking(false);
          router.push({ pathname: '/form/check', params: { exerciseId } });
        }}
      />
    </ScrollView>
  );
}
