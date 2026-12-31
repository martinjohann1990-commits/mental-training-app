import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { LibraryPreview } from '@/components/library';
import { AppText, Button, Card, EmptyState } from '@/components/ui';
import { libraryBlock, libraryWorkout } from '@/data/library';
import { BLOCK_KINDS } from '@/domain/block';
import { canPerform } from '@/domain/equipment';
import { insertExercises } from '@/domain/draft-ops';
import { LEVELS } from '@/domain/library';
import { useActiveEquipment } from '@/hooks/use-equipment';
import { useEquipmentCatalog } from '@/hooks/use-equipment-catalog';
import { useHistory } from '@/hooks/use-history';
import { useLibrary } from '@/hooks/use-library';
import { saveAsRoutine, startWorkoutFrom } from '@/lib/start-workout';
import { useActiveWorkout } from '@/stores/active-workout';
import { showSnack } from '@/stores/snackbar';
import { spacing } from '@/theme/colors';

/** Fertiges Workout oder einzelner Baustein: ansehen, starten, als Routine speichern. */
export default function LibraryItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const history = useHistory();
  const library = useLibrary(history);
  const equipment = useActiveEquipment();
  const { label } = useEquipmentCatalog();
  const active = useActiveWorkout((s) => !!s.draft);
  const [saving, setSaving] = useState(false);
  const block = libraryBlock(id);
  const workout = libraryWorkout(id);
  const item = workout ?? block;
  if (!item) return <EmptyState icon="alert-circle-outline" title="Nicht gefunden" />;
  const parts = workout ? library.partsOf(workout) : block ? [block] : [];
  const gear = library.equipmentOf(parts);
  const missing = equipment && !canPerform(equipment.config, gear);

  async function save() {
    if (!item) return;
    setSaving(true);
    try {
      const routineId = await saveAsRoutine(item.name, item.description, library.build(parts));
      showSnack('Als Routine gespeichert');
      router.replace({ pathname: '/routine/[id]', params: { id: routineId } });
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: block ? BLOCK_KINDS[block.kind] : 'Fertiges Workout' }} />
      <View style={{ gap: spacing.xs }}>
        <AppText variant="title">{item.name}</AppText>
        <AppText variant="caption" muted>
          ca. {item.minutes} min · {LEVELS[item.level]} · {gear.length ? gear.map(label).join(', ') : 'Ohne Geräte'}
        </AppText>
        <AppText>{item.description}</AppText>
      </View>
      {missing && (
        <Card>
          <AppText variant="caption">
            Dafür fehlt in „{equipment.name}“ ein Gerät. Du kannst einzelne Übungen nach dem Start mit ⇄ ersetzen.
          </AppText>
        </Card>
      )}
      {/* Historie abwarten, damit die letzten Gewichte eingetragen sind. */}
      <Button title="Jetzt starten" icon="play" disabled={!history} onPress={() => startWorkoutFrom(item.name, library.build(parts))} />
      {active && block && (
        <Button
          title="Ins laufende Workout einfügen"
          icon="playlist-plus"
          variant="secondary"
          onPress={() => {
            useActiveWorkout.getState().setExercises((l) => insertExercises(l, library.build(parts), block.kind === 'warmup' ? 'next' : 'end'));
            if (useActiveWorkout.getState().screenOpen) router.dismissTo('/workout/active');
            else router.push('/workout/active');
          }}
        />
      )}
      {workout && <Button title="Als Routine speichern" icon="content-save-outline" variant="secondary" disabled={saving || !history} onPress={() => void save()} />}
      <LibraryPreview parts={parts} library={library} />
      <AppText variant="caption" muted>
        Gewichte trägt die App vom letzten Mal ein; sonst wählst du sie beim Start. Bei Schmerzen abbrechen und die Übung tauschen.
      </AppText>
    </ScrollView>
  );
}
