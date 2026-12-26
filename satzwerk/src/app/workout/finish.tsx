import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { FormScrollView, KeyboardScreen } from '@/components/form-scroll';
import { AppText, Button, Card, EmptyState, SectionHeader, TextField, ToggleRow } from '@/components/ui';
import { describeDiff, RoutineUpdateSheet } from '@/components/workout/routine-update';
import { createRoutine, getRoutine, updateRoutineExercises } from '@/db/repo/routines';
import { saveWorkout } from '@/db/repo/workouts';
import type { RoutineRow } from '@/db/schema';
import { compareWithRoutine, mergeValues, routineFromWorkout } from '@/domain/routine-diff';
import { formatDuration, formatVolume } from '@/domain/units';
import { workoutSummary } from '@/domain/workout';
import { useExerciseMap } from '@/hooks/use-exercise-map';
import { notify } from '@/lib/confirm';
import { goBack } from '@/lib/navigation';
import { useActiveWorkout } from '@/stores/active-workout';
import { useSettings } from '@/stores/settings';
import { showSnack } from '@/stores/snackbar';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

const FEELINGS = ['😫', '😕', '😐', '🙂', '🔥'];
const ENERGY = ['Leer', 'Müde', 'Okay', 'Gut', 'Top'];

function Scale({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  const c = useColors();
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="label" muted>
        {label}
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {options.map((o, i) => {
          const v = i + 1;
          const active = value === v;
          return (
            <Pressable
              key={o}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={`${label}: ${v} von 5`}
              onPress={() => onChange(active ? null : v)}
              style={{
                flex: 1,
                alignItems: 'center',
                paddingVertical: 10,
                borderRadius: radius.md,
                backgroundColor: active ? c.accentMuted : c.surfaceAlt,
                borderWidth: 1,
                borderColor: active ? c.accent : 'transparent',
              }}>
              <AppText style={{ fontSize: o.length <= 2 ? 22 : 13, fontWeight: '700' }}>{o}</AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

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
  const [endedAt] = useState(() => Date.now());
  const routineId = draft?.routineId ?? null;

  useEffect(() => {
    if (routineId) void getRoutine(routineId).then(setRoutine);
  }, [routineId]);

  if (!draft) return <EmptyState icon="check-circle-outline" title="Kein laufendes Workout" />;
  const summary = workoutSummary(draft);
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
            ['Dauer', formatDuration((endedAt - draft.startedAt) / 1000)],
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
