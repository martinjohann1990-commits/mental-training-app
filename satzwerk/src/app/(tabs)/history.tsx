import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Divider, EmptyState, Icon, ListRow, Segmented, TextField } from '@/components/ui';
import { recentWorkoutsQuery, workoutExerciseIdsQuery, type WorkoutListItem } from '@/db/repo/workouts';
import { addMonths, startOfMonth } from '@/domain/stats';
import { formatMinutes, formatVolume } from '@/domain/units';
import { buildSearchIndex, searchWorkouts } from '@/domain/workout-search';
import { useExerciseMap } from '@/hooks/use-exercise-map';
import { useToday } from '@/hooks/use-today';
import { useSettings } from '@/stores/settings';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** So viele Workouts werden zuerst gezeichnet. */
const PAGE = 50;
const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const FEELINGS = ['😫', '😕', '😐', '🙂', '🔥'];

const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

function WorkoutRow({ w, matched = [] }: { w: WorkoutListItem; matched?: string[] }) {
  const unit = useSettings((s) => s.unit);
  return (
    <ListRow
      icon="dumbbell"
      title={`${w.name}${w.rating ? ` ${FEELINGS[w.rating - 1]}` : ''}`}
      subtitle={`${w.startedAt.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })} · ${formatMinutes(
        (w.endedAt.getTime() - w.startedAt.getTime()) / 1000,
      )} · ${w.setCount} ${w.setCount === 1 ? 'Satz' : 'Sätze'}${w.volume > 0 ? ` · ${formatVolume(w.volume, unit)}` : ''}${matched.length ? `\n${matched.join(', ')}` : ''}`}
      onPress={() => router.push({ pathname: '/workout/[id]', params: { id: w.id } })}
    />
  );
}

function Calendar({ workouts }: { workouts: WorkoutListItem[] }) {
  const c = useColors();
  const [month, setMonth] = useState(() => startOfMonth(Date.now()));
  const [selected, setSelected] = useState<string | null>(null);
  const today = useToday();

  const byDay = useMemo(() => {
    const m = new Map<string, WorkoutListItem[]>();
    for (const w of workouts) {
      const k = dayKey(w.startedAt.getTime());
      m.set(k, [...(m.get(k) ?? []), w]);
    }
    return m;
  }, [workouts]);

  const first = new Date(month);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const todayKey = dayKey(today);
  const monthCount = workouts.filter((w) => startOfMonth(w.startedAt.getTime()) === month).length;
  const selectedList = selected ? (byDay.get(selected) ?? []) : [];

  return (
    <View style={{ gap: spacing.md }}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Vorheriger Monat" hitSlop={10} onPress={() => { setMonth(addMonths(month, -1)); setSelected(null); }}>
            <Icon name="chevron-left" />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <AppText variant="heading">
              {MONTHS[first.getMonth()]} {first.getFullYear()}
            </AppText>
            <AppText variant="caption" muted>
              {monthCount} {monthCount === 1 ? 'Workout' : 'Workouts'}
            </AppText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Nächster Monat" hitSlop={10} onPress={() => { setMonth(addMonths(month, 1)); setSelected(null); }}>
            <Icon name="chevron-right" />
          </Pressable>
        </View>
        <View style={styles.grid}>
          {WEEKDAYS.map((d) => (
            <AppText key={d} variant="caption" muted style={styles.cellLabel}>
              {d}
            </AppText>
          ))}
          {cells.map((day, i) => {
            if (day === null) return <View key={`e${i}`} style={styles.cell} />;
            const k = `${first.getFullYear()}-${first.getMonth()}-${day}`;
            const has = byDay.has(k);
            const isSel = selected === k;
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityLabel={`${day}. ${MONTHS[first.getMonth()]}${has ? `, ${byDay.get(k)!.length} Workout` : ''}`}
                disabled={!has}
                onPress={() => setSelected(isSel ? null : k)}
                style={styles.cell}>
                <View
                  style={[
                    styles.day,
                    has && { backgroundColor: isSel ? c.accent : c.accentMuted },
                    k === todayKey && { borderWidth: 1, borderColor: c.textMuted },
                  ]}>
                  <AppText style={{ fontWeight: has ? '800' : '500', color: has ? (isSel ? c.onAccent : c.accent) : c.text }}>{day}</AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>
      {selectedList.length > 0 && (
        <Card style={{ paddingVertical: spacing.xs }}>
          {selectedList.map((w, i) => (
            <View key={w.id}>
              {i > 0 && <Divider />}
              <WorkoutRow w={w} />
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

export default function HistoryScreen() {
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const { data: workouts } = useLiveQuery(recentWorkoutsQuery(5000));
  const { data: links } = useLiveQuery(workoutExerciseIdsQuery());
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const map = useExerciseMap();
  const c = useColors();

  const exerciseNames = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const l of links) {
      const name = map.get(l.exerciseId)?.name;
      const list = m.get(l.workoutId) ?? [];
      if (name && !list.includes(name)) m.set(l.workoutId, [...list, name]);
    }
    return m;
  }, [links, map]);
  const index = useMemo(() => buildSearchIndex(workouts, exerciseNames), [workouts, exerciseNames]);
  // Das Tippen hat Vorrang vor dem Neuaufbau der langen Liste.
  const search = useDeferredValue(query);
  const results = useMemo(() => searchWorkouts(index, search), [index, search]);

  const groups = useMemo(() => {
    const m = new Map<number, typeof results>();
    for (const r of results.slice(0, limit)) {
      const k = startOfMonth(r.workout.startedAt.getTime());
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return [...m.entries()];
  }, [results, limit]);
  const monthTotals = useMemo(() => {
    const m = new Map<number, number>();
    for (const r of results) {
      const k = startOfMonth(r.workout.startedAt.getTime());
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  }, [results]);

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
      <Segmented
        options={[
          { value: 'list', label: 'Liste' },
          { value: 'calendar', label: 'Kalender' },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'list' && workouts.length > 0 && (
        <View>
          <TextField accessibilityLabel="Verlauf durchsuchen" placeholder="Workout, Übung oder Monat suchen" value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" style={{ paddingRight: 44 }} />
          {query.length > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel="Suche löschen" onPress={() => setQuery('')} style={styles.clear}>
              <Icon name="close-circle" size={20} color={c.textMuted} />
            </Pressable>
          )}
        </View>
      )}
      {workouts.length === 0 ? (
        <EmptyState icon="history" title="Noch keine Workouts" text="Gespeicherte Workouts erscheinen hier." />
      ) : view === 'calendar' ? (
        <Calendar workouts={workouts} />
      ) : results.length === 0 ? (
        <EmptyState icon="magnify" title="Nichts gefunden" text={`Kein Workout passt zu „${query.trim()}“.`} />
      ) : (
        groups.map(([month, list]) => {
          const d = new Date(month);
          return (
            <View key={month} style={{ gap: spacing.sm }}>
              <AppText variant="label" muted style={{ textTransform: 'uppercase', letterSpacing: 0.6, marginTop: spacing.sm }}>
                {MONTHS[d.getMonth()]} {d.getFullYear()} · {monthTotals.get(month)}
              </AppText>
              <Card style={{ paddingVertical: spacing.xs }}>
                {list.map(({ workout: w, matched }, i) => (
                  <View key={w.id}>
                    {i > 0 && <Divider />}
                    <WorkoutRow w={w} matched={matched} />
                  </View>
                ))}
              </Card>
            </View>
          );
        })
      )}
      {view === 'list' && results.length > limit && (
        <Button title={`Ältere anzeigen (${results.length - limit})`} variant="secondary" onPress={() => setLimit(limit + 2 * PAGE)} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  clear: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm },
  cellLabel: { width: `${100 / 7}%`, textAlign: 'center', paddingVertical: 4 },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3 },
  day: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
