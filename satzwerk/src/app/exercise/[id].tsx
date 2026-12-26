import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, ScrollView, View } from 'react-native';

import { ExerciseMedia } from '@/components/exercise-media';
import { ExerciseProgress } from '@/components/exercise-progress';
import { equipmentIcon } from '@/components/icons';
import { AppText, Button, Card, Chip, ChipRow, EmptyState, ListRow, SectionHeader, Segmented } from '@/components/ui';
import { allExercisesQuery, archiveExercise } from '@/db/repo/exercises';
import { allFormChecksQuery } from '@/db/repo/form-checks';
import { LOGGING_TYPES, MUSCLES } from '@/domain/catalog';
import { canPerform } from '@/domain/equipment';
import { PROFILE_BY_EXERCISE } from '@/domain/form/profiles';
import { useActiveEquipment } from '@/hooks/use-equipment';
import { useEquipmentCatalog } from '@/hooks/use-equipment-catalog';
import { useHistory } from '@/hooks/use-history';
import { goBack } from '@/lib/navigation';
import { spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

function confirm(title: string, message: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Abbrechen', style: 'cancel' },
    { text: 'Löschen', style: 'destructive', onPress: onConfirm },
  ]);
}

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: all } = useLiveQuery(allExercisesQuery());
  const active = useActiveEquipment();
  const { label: equipmentLabel } = useEquipmentCatalog();
  const c = useColors();
  const ex = all.find((e) => e.id === id);
  const history = useHistory();
  const { data: checks } = useLiveQuery(allFormChecksQuery());
  const lastCheck = checks.find((f) => f.exerciseId === id);
  const [tab, setTab] = useState<'progress' | 'info' | null>(null);
  // Ohne Trainingsdaten ist die Anleitung hilfreicher als ein leerer Verlauf.
  const view = tab ?? (history?.sets.some((s) => s.exerciseId === id) ? 'progress' : 'info');

  if (!ex) {
    return <EmptyState icon="alert-circle-outline" title="Übung nicht gefunden" />;
  }

  const parts = (ex.complexParts ?? []).map((pid) => all.find((e) => e.id === pid)).filter((e) => !!e);
  const available = active ? canPerform(active.config, ex.equipment) : true;

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: ex.isCustom ? 'Eigene Übung' : 'Übung' }} />
      <AppText variant="title">{ex.name}</AppText>

      <AppText muted style={{ marginTop: -spacing.sm }}>
        {[MUSCLES[ex.primaryMuscle], ex.equipment.length ? ex.equipment.map(equipmentLabel).join(', ') : 'Körpergewicht'].join(' · ')}
      </AppText>
      {history && (
        <Segmented
          options={[
            { value: 'progress', label: 'Fortschritt' },
            { value: 'info', label: 'Ausführung & Info' },
          ]}
          value={view}
          onChange={setTab}
        />
      )}

      {history && view === 'progress' && <ExerciseProgress history={history} exerciseId={ex.id} loggingType={ex.loggingType} equipment={ex.equipment} />}

      {history && view === 'info' && (
        <>
      {(ex.isCustom || PROFILE_BY_EXERCISE.has(ex.id)) && (
        <Card style={{ paddingVertical: spacing.xs }}>
          <ListRow
            icon="video-outline"
            title="Technik per Video prüfen"
            subtitle={lastCheck ? `Zuletzt am ${lastCheck.createdAt.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}` : 'Film dich und bekomm Hinweise'}
            onPress={() => router.push({ pathname: '/form/check', params: { exerciseId: ex.id } })}
          />
        </Card>
      )}
      <Card>
        <AppText variant="label" muted>
          Hauptmuskel
        </AppText>
        <ChipRow>
          <Chip label={MUSCLES[ex.primaryMuscle]} selected />
        </ChipRow>
        {ex.secondaryMuscles.length > 0 && (
          <>
            <AppText variant="label" muted style={{ marginTop: spacing.sm }}>
              Sekundär
            </AppText>
            <ChipRow>
              {ex.secondaryMuscles.map((m) => (
                <Chip key={m} label={MUSCLES[m]} />
              ))}
            </ChipRow>
          </>
        )}
      </Card>

      <Card>
        <AppText variant="label" muted>
          Equipment
        </AppText>
        <ChipRow>
          {ex.equipment.length === 0 ? (
            <Chip label="Körpergewicht" icon="human-handsup" />
          ) : (
            ex.equipment.map((e) => <Chip key={e} label={equipmentLabel(e)} icon={equipmentIcon(e)} />)
          )}
        </ChipRow>
        {active && (
          <AppText variant="caption" muted={available} style={!available ? { color: c.danger } : undefined}>
            {available ? `✓ Mit Profil „${active.name}“ machbar` : `Mit Profil „${active.name}“ nicht vollständig machbar`}
          </AppText>
        )}
        <AppText variant="label" muted style={{ marginTop: spacing.sm }}>
          Erfassung
        </AppText>
        <AppText>{LOGGING_TYPES[ex.loggingType].label}</AppText>
      </Card>

      {parts.length > 0 && (
        <View>
          <SectionHeader>Bewegungen im Komplex</SectionHeader>
          <Card style={{ paddingVertical: spacing.xs }}>
            {parts.map((p, i) => (
              <ListRow
                key={`${p.id}-${i}`}
                title={`${i + 1}. ${p.name}`}
                onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: p.id } })}
              />
            ))}
          </Card>
        </View>
      )}

      {ex.instructions ? (
        <View>
          <SectionHeader>Ausführung</SectionHeader>
          <Card>
            <AppText>{ex.instructions}</AppText>
          </Card>
        </View>
      ) : null}

      <ExerciseMedia exerciseId={ex.id} mediaUri={ex.mediaUri} />
        </>
      )}

      {ex.isCustom && (
        <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
          <Button
            title="Bearbeiten"
            icon="pencil"
            variant="secondary"
            onPress={() => router.push({ pathname: '/exercise/edit', params: { id: ex.id } })}
          />
          <Button
            title="Übung löschen"
            icon="trash-can-outline"
            variant="danger"
            onPress={() =>
              confirm('Übung löschen?', `„${ex.name}“ wird aus der Bibliothek entfernt.`, () => {
                void archiveExercise(ex.id).then(() => goBack('/exercises'));
              })
            }
          />
        </View>
      )}
    </ScrollView>
  );
}
