import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { allExercisesQuery, createCustomExercise, recentExerciseIdsQuery } from '@/db/repo/exercises';
import type { ExerciseRow } from '@/db/schema';
import { MUSCLE_KEYS, MUSCLES, type Muscle } from '@/domain/catalog';
import { filterExercises } from '@/domain/exercise-filter';
import { useActiveEquipment } from '@/hooks/use-equipment';
import { useEquipmentCatalog } from '@/hooks/use-equipment-catalog';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { exerciseIcon } from './icons';
import { AppText, Button, Chip, Icon, TextField } from './ui';

type Props = {
  visible: boolean;
  onClose: () => void;
  onPick: (id: string) => void;
  onPickMany?: (ids: string[]) => void;
  /** Mehrere markieren und gemeinsam hinzufügen (Reihenfolge = Auswahlreihenfolge). */
  multi?: boolean;
  excludeIds?: string[];
  title?: string;
  /** „Ersetzen“: ähnliche Übungen (gleicher Hauptmuskel, vorhandenes Equipment) zuerst. */
  similarTo?: ExerciseRow;
};

type Row = { kind: 'header'; key: string; title: string } | { kind: 'item'; key: string; ex: ExerciseRow };

/** Übungsauswahl mit Suche, Muskel- und Equipment-Filter. */
export function ExercisePicker(props: Props) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose}>
      {/* Inhalt nur bei Sichtbarkeit mounten: Suche und Auswahl beginnen jedes Mal frisch. */}
      {props.visible && <PickerContent {...props} />}
    </Modal>
  );
}

function PickerContent({ onClose, onPick, onPickMany, multi, excludeIds, title, similarTo }: Props) {
  const c = useColors();
  const { data } = useLiveQuery(allExercisesQuery());
  const { data: recent } = useLiveQuery(recentExerciseIdsQuery());
  const equipment = useActiveEquipment();
  const { label: equipmentLabel } = useEquipmentCatalog();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [onlyAvailable, setOnlyAvailable] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);

  const rows = useMemo<Row[]>(() => {
    const pool = data.filter((e) => !excludeIds?.includes(e.id) && e.id !== similarTo?.id);
    const list = filterExercises(pool, { query, muscle, equipment: null, onlyAvailable }, equipment?.config ?? null);
    const items = (l: ExerciseRow[], prefix: string): Row[] => l.map((ex) => ({ kind: 'item', key: prefix + ex.id, ex }));
    if (query || muscle) return items(list, '');

    const top = similarTo
      ? list
          .filter((e) => e.primaryMuscle === similarTo.primaryMuscle)
          // Gleiche Erfassung (kg × Wdh. usw.) zuerst, damit die Satzvorgaben passen.
          .sort((a, b) => Number(b.loggingType === similarTo.loggingType) - Number(a.loggingType === similarTo.loggingType))
      : recent.map((r) => list.find((e) => e.id === r.id)).filter((e) => !!e);
    if (top.length === 0) return items(list, '');
    const topIds = new Set(top.map((e) => e.id));
    return [
      { kind: 'header', key: 'h1', title: similarTo ? `Ähnlich · ${MUSCLES[similarTo.primaryMuscle]}` : 'Zuletzt trainiert' },
      ...items(top, 't-'),
      { kind: 'header', key: 'h2', title: 'Alle Übungen' },
      ...items(list.filter((e) => !topIds.has(e.id)), ''),
    ];
  }, [data, excludeIds, similarTo, query, muscle, onlyAvailable, equipment, recent]);

  const choose = (id: string) => {
    if (multi) setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    else onPick(id);
  };

  async function createFromQuery() {
    const id = await createCustomExercise({
      name: query,
      primaryMuscle: muscle ?? similarTo?.primaryMuscle ?? 'full_body',
      secondaryMuscles: [],
      equipment: [],
      loggingType: similarTo?.loggingType ?? 'weight_reps',
      instructions: '',
      complexParts: null,
    });
    setQuery('');
    choose(id);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <AppText variant="heading" numberOfLines={1}>
              {title ?? 'Übung auswählen'}
            </AppText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Auswahl schließen" hitSlop={10} onPress={onClose} style={{ padding: spacing.sm }}>
            <Icon name="close" />
          </Pressable>
        </View>
        <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
          <TextField placeholder="Suchen …" value={query} onChangeText={setQuery} autoCorrect={false} accessibilityLabel="Übung suchen" />
        </View>
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
            <Chip label="Mein Equipment" icon="check-decagram-outline" selected={onlyAvailable} onPress={() => setOnlyAvailable(!onlyAvailable)} />
            {MUSCLE_KEYS.map((m) => (
              <Chip key={m} label={MUSCLES[m]} selected={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
            ))}
          </ScrollView>
        </View>
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48 }}
          renderItem={({ item }) => {
            if (item.kind === 'header') {
              return (
                <AppText variant="label" muted style={{ textTransform: 'uppercase', letterSpacing: 0.6, marginTop: spacing.lg, marginBottom: spacing.xs }}>
                  {item.title}
                </AppText>
              );
            }
            const { ex } = item;
            const pos = selected.indexOf(ex.id);
            return (
              <Pressable
                accessibilityRole={multi ? 'checkbox' : 'button'}
                accessibilityState={multi ? { checked: pos >= 0 } : undefined}
                accessibilityLabel={ex.name}
                onPress={() => choose(ex.id)}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}>
                <View style={{ width: 42, height: 42, borderRadius: radius.md, backgroundColor: pos >= 0 ? c.accent : c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                  {pos >= 0 ? (
                    <AppText style={{ color: c.onAccent, fontWeight: '800' }}>{pos + 1}</AppText>
                  ) : (
                    <Icon name={exerciseIcon(ex.primaryMuscle, ex.equipment)} size={20} color={c.accent} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontWeight: '600' }}>{ex.name}</AppText>
                  <AppText variant="caption" muted numberOfLines={1}>
                    {[MUSCLES[ex.primaryMuscle], ex.equipment.map(equipmentLabel).join(', ') || 'Körpergewicht'].join(' · ')}
                  </AppText>
                </View>
              </Pressable>
            );
          }}
          ListFooterComponent={
            query.trim().length >= 2 ? (
              <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
                {rows.length === 0 && (
                  <AppText muted style={{ textAlign: 'center' }}>
                    {onlyAvailable ? 'Nichts gefunden – „Mein Equipment“ ausschalten zeigt mehr.' : 'Nichts gefunden.'}
                  </AppText>
                )}
                <Button title={`„${query.trim()}“ neu anlegen`} icon="plus" variant="secondary" small onPress={() => void createFromQuery()} />
              </View>
            ) : undefined
          }
        />
        {multi && selected.length > 0 && (
          <View style={{ padding: spacing.lg, paddingTop: spacing.sm }}>
            <Button title={`${selected.length} ${selected.length === 1 ? 'Übung' : 'Übungen'} hinzufügen`} icon="plus" onPress={() => onPickMany?.(selected)} />
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
