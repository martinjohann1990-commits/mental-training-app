import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { FormScrollView, KeyboardScreen } from '@/components/form-scroll';
import { AppText, Button, Card, EmptyState, SectionHeader, TextField, ToggleRow } from '@/components/ui';
import { ENERGY, FEELINGS, Scale } from '@/components/workout/feeling';
import { describeDiff, RoutineUpdateSheet } from '@/components/workout/routine-update';
import { createRoutine, getRoutine, updateRoutineExercises } from '@/db/repo/routines';
import { saveWorkout } from '@/db/repo/workouts';
import type { RoutineRow } from '@/db/schema';
import { compareWithRoutine, mergeValues, routineFromWorkout } from '@/domain/routine-diff';
import { formatMinutes, formatVolume } from '@/domain/units';
import { workoutSummary } from '@/domain/workout';
import { useExerciseMap } from '@/hooks/use-exercise-map';
import { runAutoBackupIfDue } from '@/lib/auto-backup';
import { notify } from '@/lib/confirm';
import { goBack } from '@/lib/navigation';
import { useActiveWorkout } from '@/stores/active-workout';
import { useSettings } from '@/stores/settings';
import { showSnack } from '@/stores/snackbar';
import { spacing } from '@/theme/colors';

/** Ab 3 Stunden wurde das Beenden wahrscheinlich vergessen. */
const LONG_WORKOUT = 3 * 3_600_000;

export default function FinishWorkoutScreen() {
  const draft = useActiveWorkout((s) => s.draft);
  const discard = useActiveWorkout((s) => s.discard);
  const { unit, updateRoutineValues, setUpdateRoutineValues } = useSettings();
  const map = useExerciseMap();
  const [name, setName] = useState(draft?.name ?? '');
  const [notes, setNotes] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [routine, setRoutine] = useState<RoutineRow | null>(null);
  const [openedAt] = useState(() => Date.now());
  const [minutes, setMinutes] = useState('');
  const routineId = draft?.routineId ?? null;

  useEffect(() => {
    if (routineId) void getRoutine(routineId).then(setRoutine);
  }, [routineId]);

  if (!draft) return <EmptyState icon="check-circle-outline" title="Kein laufendes Workout" />;
  const summary = workoutSummary(draft);
  // Beenden vergessen? Dann lässt sich die Dauer direkt korrigieren.
  const tooLong = openedAt - draft.startedAt > LONG_WORKOUT;
  const corrected = parseInt(minutes, 10);
  const endedAt = tooLong && corrected > 0 ? Math.min(openedAt, draft.startedAt + corrected * 60_000) : openedAt;
  const openSets = draft.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.completed).length, 0);
  const diff = routine ? compareWithRoutine(routine.exercises, draft.exercises) : null;
  const nameOf = (id: string) => map.get(id)?.name ?? 'Übung';

  async function save(routineAction: 'overwrite' | 'values' | 'new' | 'keep') {
    if (!draft) return;
    setAsking(false);
    setSaving(true);
    try {
      const id = await saveWorkout(draft, { name, notes, rating, energy }, endedAt);
      if (routine && routineAction === 'overwrite') {
        await updateRoutineExercises(routine.id, routineFromWorkout(routine.exercises, draft.exercises));
        showSnack(`Routine „${routine.name}“ überschrieben`, { label: 'Rückgängig', onPress: () => void updateRoutineExercises(routine.id, routine.exercises) });
      } else if (routine && routineAction === 'values') {
        await updateRoutineExercises(routine.id, mergeValues(routine.exercises, draft.exercises));
        showSnack(`Neue Werte in „${routine.name}“ übernommen`, { label: 'Rückgängig', onPress: () => void updateRoutineExercises(routine.id, routine.exercises) });
      } else if (routine && routineAction === 'new') {
        const copy = name.trim() && name.trim() !== routine.name ? name : `${routine.name} (neu)`;
        await createRoutine({ name: copy, notes: routine.notes, folderId: routine.folderId, exercises: routineFromWorkout(routine.exercises, draft.exercises) });
        showSnack(`Routine „${copy}“ gespeichert`);
      }
      discard();
      setTimeout(() => void runAutoBackupIfDue(), 2500);
      if (router.canDismiss()) router.dismissAll();
      router.replace({ pathname: '/workout/[id]', params: { id, fresh: '1' } });
    } catch (e) {
      setSaving(false);
      notify('Speichern fehlgeschlagen', `${e instanceof Error ? e.message : 'Unbekannter Fehler'} – dein Workout ist noch da, versuche es erneut.`);
    }
  }

  return (
    <KeyboardScreen>
      <Stack.Screen options={{ title: 'Workout abschließen' }} />
      <FormScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
        <Card style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          {[
            ['Dauer', formatMinutes((endedAt - draft.startedAt) / 1000)],
            ['Sätze', String(summary.sets)],
            ['Volumen', formatVolume(summary.volume, unit)],
          ].map(([k, v]) => (
            <View key={k} style={{ alignItems: 'center' }}>
              <AppText variant="caption" muted>
                {k}
              </AppText>
              <AppText variant="heading">{v}</AppText>
            </View>
          ))}
        </Card>
        {tooLong && (
          <Card>
            <AppText style={{ fontWeight: '700' }}>Beenden vergessen?</AppText>
            <AppText variant="caption" muted>
              Das Workout läuft seit über {Math.floor((openedAt - draft.startedAt) / 3_600_000)} Stunden. Trag hier die echte Dauer ein, sonst verfälscht es deine Statistik.
            </AppText>
            <TextField label="Tatsächliche Dauer (Minuten)" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" placeholder="z. B. 60" />
          </Card>
        )}
        {openSets > 0 && (
          <AppText variant="caption" muted>
            {openSets} {openSets === 1 ? 'Satz ist' : 'Sätze sind'} noch offen und {openSets === 1 ? 'wird' : 'werden'} nicht gespeichert.
          </AppText>
        )}

        <TextField label="Name" value={name} onChangeText={setName} />
        <SectionHeader>Wie war’s?</SectionHeader>
        <Scale label="Gefühl" options={FEELINGS} value={rating} onChange={setRating} />
        <Scale label="Energie" options={ENERGY} value={energy} onChange={setEnergy} />
        <TextField label="Notizen (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Schlaf, Stress, was lief gut, was nicht?" />

        {routine && diff && !diff.structural && diff.values.length > 0 && (
          <Card style={{ paddingVertical: spacing.xs }}>
            <ToggleRow
              label={`Neue Werte in „${routine.name}“ übernehmen`}
              hint="Gewichte und Wdh. der abgehakten Sätze werden zur neuen Vorgabe"
              value={updateRoutineValues}
              onChange={setUpdateRoutineValues}
            />
          </Card>
        )}

        <Button
          title={saving ? 'Speichern …' : 'Workout speichern'}
          icon="check"
          disabled={saving}
          onPress={() => {
            if (diff?.structural) setAsking(true);
            else void save(diff?.values.length && updateRoutineValues ? 'values' : 'keep');
          }}
        />
        <Button title="Zurück zum Workout" variant="ghost" onPress={() => goBack('/workout/active')} />
      </FormScrollView>
      {routine && diff && (
        <RoutineUpdateSheet
          visible={asking}
          onClose={() => setAsking(false)}
          routineName={routine.name}
          changes={describeDiff(diff, nameOf)}
          onOverwrite={() => void save('overwrite')}
          onKeep={() => void save('keep')}
          onSaveAsNew={() => void save('new')}
        />
      )}
    </KeyboardScreen>
  );
}
