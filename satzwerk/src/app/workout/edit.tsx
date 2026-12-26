import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { FormScrollView, KeyboardScreen } from '@/components/form-scroll';
import { AppText, Button, Card, EmptyState, Icon, SectionHeader, TextField } from '@/components/ui';
import { ExerciseListEditor } from '@/components/workout/exercise-list-editor';
import { ENERGY, FEELINGS, Scale } from '@/components/workout/feeling';
import { detailToDraftExercises, getWorkoutDetail, updateWorkout, type WorkoutDetail } from '@/db/repo/workouts';
import { dayKey, dayToTime, formatDay } from '@/domain/body';
import { type DraftExercise, hasValues } from '@/domain/workout';
import { useExerciseMap } from '@/hooks/use-exercise-map';
import { useUnsavedGuard } from '@/hooks/use-unsaved-guard';
import { confirmAction, notify } from '@/lib/confirm';
import { goBack } from '@/lib/navigation';
import { showSnack } from '@/stores/snackbar';
import { spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

const MINUTE = 60_000;

export default function EditWorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detail, setDetail] = useState<WorkoutDetail | null | undefined>(undefined);
  useEffect(() => {
    void getWorkoutDetail(id).then(setDetail);
  }, [id]);
  if (detail === undefined) return null;
  if (detail === null) return <EmptyState icon="alert-circle-outline" title="Workout nicht gefunden" />;
  return <EditForm detail={detail} />;
}

const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

function EditForm({ detail }: { detail: WorkoutDetail }) {
  const c = useColors();
  const map = useExerciseMap();
  const start = detail.startedAt.getTime();
  const end = detail.endedAt.getTime();
  const initial = { day: dayKey(start), time: clock(detail.startedAt), minutes: String(Math.max(1, Math.round((end - start) / MINUTE))) };

  const [name, setName] = useState(detail.name);
  const [notes, setNotes] = useState(detail.notes);
  const [rating, setRating] = useState(detail.rating);
  const [energy, setEnergy] = useState(detail.energy);
  const [day, setDay] = useState(initial.day);
  const [time, setTime] = useState(initial.time);
  const [minutes, setMinutes] = useState(initial.minutes);
  const [exercises, setExercises] = useState<DraftExercise[]>(() => detailToDraftExercises(detail, true));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [today] = useState(() => dayKey(Date.now()));
  const leave = useUnsavedGuard(dirty);

  /** Setter, der das Formular als geändert markiert. */
  const track =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setDirty(true);
    };

  const shiftDay = (delta: number) => {
    const d = new Date(dayToTime(day));
    d.setDate(d.getDate() + delta);
    const k = dayKey(d);
    if (k <= today) track(setDay)(k);
  };

  /** Neue Zeiten; Unverändertes bleibt sekundengenau erhalten. null = ungültige Eingabe. */
  function times(): { startedAt: number; endedAt: number } | null {
    let startedAt = start;
    if (day !== initial.day || time !== initial.time) {
      const m = /^(\d{1,2})[:.](\d{2})$/.exec(time.trim());
      if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) {
        notify('Uhrzeit prüfen', 'Bitte gib die Startzeit als Stunde:Minute ein, z. B. 18:30.');
        return null;
      }
      const d = new Date(dayToTime(day));
      d.setHours(Number(m[1]), Number(m[2]), 0, 0);
      startedAt = d.getTime();
    }
    let duration = end - start;
    if (minutes !== initial.minutes) {
      const min = Number(minutes.trim());
      if (!Number.isInteger(min) || min < 1 || min > 1440) {
        notify('Dauer prüfen', 'Bitte gib die Dauer in ganzen Minuten ein (1 bis 1440).');
        return null;
      }
      duration = min * MINUTE;
    }
    if (startedAt > Date.now()) {
      notify('Startzeit prüfen', 'Das Workout kann nicht in der Zukunft liegen.');
      return null;
    }
    return { startedAt, endedAt: startedAt + duration };
  }

  async function write(when: { startedAt: number; endedAt: number }, list: DraftExercise[]) {
    setSaving(true);
    try {
      await updateWorkout(detail.id, { name, notes, rating, energy, ...when }, list);
      showSnack('Workout aktualisiert');
      leave(() => goBack('/history'));
    } catch (e) {
      setSaving(false);
      notify('Speichern fehlgeschlagen', `${e instanceof Error ? e.message : 'Unbekannter Fehler'} – das Workout ist unverändert.`);
    }
  }

  function save() {
    const when = times();
    if (!when) return;
    const list = exercises
      .map((e) => ({ ...e, sets: e.sets.filter((s) => hasValues(s, map.get(e.exerciseId)?.loggingType ?? 'weight_reps')) }))
      .filter((e) => e.sets.length > 0);
    if (list.length === 0) {
      notify('Keine Sätze', 'Das Workout braucht mindestens einen ausgefüllten Satz. Ganz entfernen kannst du es mit „Workout löschen“.');
      return;
    }
    const count = (l: DraftExercise[]) => l.reduce((n, e) => n + e.sets.length, 0);
    const empty = count(exercises) - count(list);
    if (empty > 0) {
      confirmAction('Leere Sätze entfernen?', `${empty} ${empty === 1 ? 'Satz hat' : 'Sätze haben'} keine Wdh. bzw. Zeit und ${empty === 1 ? 'wird' : 'werden'} nicht gespeichert.`, 'Speichern', () => void write(when, list), false);
    } else {
      void write(when, list);
    }
  }

  return (
    <KeyboardScreen>
      <Stack.Screen options={{ title: 'Workout bearbeiten' }} />
      <FormScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
        <TextField label="Name" value={name} onChangeText={track(setName)} />
        <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Vorheriger Tag" hitSlop={10} onPress={() => shiftDay(-1)}>
            <Icon name="chevron-left" />
          </Pressable>
          <AppText variant="heading" style={{ flex: 1, textAlign: 'center' }}>
            {day === today ? 'Heute' : formatDay(day)}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Nächster Tag"
            hitSlop={10}
            disabled={day >= today}
            onPress={() => shiftDay(1)}
            style={{ opacity: day >= today ? 0.3 : 1 }}>
            <Icon name="chevron-right" />
          </Pressable>
        </Card>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <TextField label="Start (Uhrzeit)" value={time} onChangeText={track(setTime)} keyboardType="numbers-and-punctuation" placeholder="18:30" />
          </View>
          <View style={{ flex: 1 }}>
            <TextField label="Dauer (Minuten)" value={minutes} onChangeText={track(setMinutes)} keyboardType="number-pad" />
          </View>
        </View>

        <SectionHeader>Übungen</SectionHeader>
        <ExerciseListEditor
          mode="log"
          history={null}
          exercises={exercises}
          onChange={(fn) => {
            setExercises(fn);
            setDirty(true);
          }}
        />

        <SectionHeader>Wie war’s?</SectionHeader>
        <Scale label="Gefühl" options={FEELINGS} value={rating} onChange={track(setRating)} />
        <Scale label="Energie" options={ENERGY} value={energy} onChange={track(setEnergy)} />
        <TextField label="Notizen (optional)" value={notes} onChangeText={track(setNotes)} multiline />

        <AppText variant="caption" muted style={{ color: c.textMuted }}>
          Statistiken und Rekorde werden automatisch neu berechnet. Deine Routine bleibt unverändert.
        </AppText>
        <Button title={saving ? 'Speichern …' : 'Änderungen speichern'} icon="check" disabled={saving} onPress={save} />
      </FormScrollView>
    </KeyboardScreen>
  );
}
