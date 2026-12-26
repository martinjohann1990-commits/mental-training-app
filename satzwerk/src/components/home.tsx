import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { RoutineRow } from '@/db/schema';
import { estimateMinutes } from '@/domain/routine-plan';
import { startOfWeek, weekStreak } from '@/domain/stats';
import { formatDuration } from '@/domain/units';
import { useToday } from '@/hooks/use-today';
import { useActiveWorkout } from '@/stores/active-workout';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { AppText, Icon } from './ui';
import { useNow } from './workout/rest-bar';

const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** Diese Woche auf einen Blick: Trainingstage und Wochenserie. */
export function WeekStrip({ starts }: { starts: number[] }) {
  const c = useColors();
  const now = useToday();
  const monday = startOfWeek(now);
  const dayAt = (i: number) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    return d;
  };
  const trained = new Set(starts.map((t) => new Date(t).toDateString()));
  const today = new Date(now).toDateString();
  const count = starts.filter((t) => t >= monday).length;
  const streak = weekStreak(starts, now);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${count} ${count === 1 ? 'Workout' : 'Workouts'} diese Woche, Serie ${streak} ${streak === 1 ? 'Woche' : 'Wochen'}. Zum Verlauf`}
      onPress={() => router.push('/history')}
      style={[styles.panel, { backgroundColor: c.surface, borderColor: c.border }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <AppText style={{ fontWeight: '700' }}>
          {count === 0 ? 'Diese Woche noch offen' : `${count} ${count === 1 ? 'Workout' : 'Workouts'} diese Woche`}
        </AppText>
        {streak > 1 && <AppText style={{ fontWeight: '700' }}>🔥 {streak} Wochen</AppText>}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {DAYS.map((d, i) => {
          const date = dayAt(i);
          const done = trained.has(date.toDateString());
          const isToday = date.toDateString() === today;
          return (
            <View key={d} style={{ alignItems: 'center', gap: 4 }}>
              <AppText variant="caption" muted={!isToday} style={{ fontWeight: isToday ? '800' : '500' }}>
                {d}
              </AppText>
              <View style={[styles.day, { backgroundColor: done ? c.accent : c.surfaceAlt, borderColor: isToday ? c.accent : 'transparent' }]}>
                {done ? (
                  <Icon name="check-bold" size={16} color={c.onAccent} />
                ) : (
                  <AppText variant="caption" muted>
                    {date.getDate()}
                  </AppText>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </Pressable>
  );
}

/** Farbverlauf als Kartenhintergrund (SVG, daher ohne zusätzliches natives Modul). */
function AccentGradient() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="hero" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FF8A3D" />
          <Stop offset="1" stopColor="#F04E0A" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#hero)" />
    </Svg>
  );
}

/** Große Aktionskarte: laufendes Workout, nächste Routine oder freies Training. */
export function HeroCard({ label, title, subtitle, action, onPress }: { label: string; title: string; subtitle: string; action: string; onPress: () => void }) {
  const ink = '#1A0A00';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${action}: ${title}`} onPress={onPress} style={({ pressed }) => [styles.hero, { opacity: pressed ? 0.85 : 1 }]}>
      <AccentGradient />
      <View style={styles.heroContent}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="caption" style={{ color: ink, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8 }}>
            {label}
          </AppText>
          <AppText variant="title" numberOfLines={2} style={{ color: ink }}>
            {title}
          </AppText>
          <AppText variant="caption" numberOfLines={2} style={{ color: ink, fontWeight: '600' }}>
            {subtitle}
          </AppText>
        </View>
        <View style={[styles.heroButton, { backgroundColor: ink }]}>
          <Icon name="play" size={28} color="#FF8A3D" />
        </View>
      </View>
    </Pressable>
  );
}

export function ActiveWorkoutHero() {
  const draft = useActiveWorkout((s) => s.draft);
  const now = useNow(1000);
  if (!draft) return null;
  const done = draft.exercises.reduce((n, e) => n + e.sets.filter((s) => s.completed).length, 0);
  const total = draft.exercises.reduce((n, e) => n + e.sets.length, 0);
  return (
    <HeroCard
      label={`Läuft · ${formatDuration((now - draft.startedAt) / 1000)}`}
      title={draft.name}
      subtitle={`${done} von ${total} Sätzen geschafft`}
      action="Laufendes Workout fortsetzen"
      onPress={() => router.push('/workout/active')}
    />
  );
}

export function lastDoneText(at: number | undefined, now: number): string {
  if (!at) return 'noch nie gemacht';
  const day = (t: number) => new Date(t).setHours(12, 0, 0, 0);
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  return days <= 0 ? 'heute gemacht' : days === 1 ? 'gestern' : `vor ${days} Tagen`;
}

export function routineFacts(r: RoutineRow, lastAt: number | undefined, now: number, isCardio?: (exerciseId: string) => boolean): string {
  if (r.exercises.length === 0) return 'Noch keine Übungen';
  const minutes = estimateMinutes(r.exercises, isCardio);
  return [`${r.exercises.length} ${r.exercises.length === 1 ? 'Übung' : 'Übungen'}`, minutes && `ca. ${minutes} min`, lastDoneText(lastAt, now)].filter(Boolean).join(' · ');
}

export function RoutineCard({ r, names, facts, onStart, onMenu }: { r: RoutineRow; names: string; facts: string; onStart: () => void; onMenu: () => void }) {
  const c = useColors();
  const empty = r.exercises.length === 0;
  return (
    <View style={[styles.routine, { backgroundColor: c.surface, borderColor: c.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Routine ${r.name} öffnen`}
        onPress={() => router.push({ pathname: '/routine/[id]', params: { id: r.id } })}
        style={({ pressed }) => ({ flex: 1, gap: 2, opacity: pressed ? 0.6 : 1 })}>
        <AppText variant="heading" numberOfLines={2}>
          {r.name}
        </AppText>
        <AppText variant="caption" muted>
          {facts}
        </AppText>
        {!!names && (
          <AppText variant="caption" muted numberOfLines={1}>
            {names}
          </AppText>
        )}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Optionen für ${r.name}`} hitSlop={8} onPress={onMenu} style={{ padding: 6 }}>
        <Icon name="dots-vertical" color={c.textMuted} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${r.name} starten`}
        disabled={empty}
        onPress={onStart}
        style={({ pressed }) => [styles.play, { backgroundColor: c.accentMuted, opacity: empty ? 0.35 : pressed ? 0.6 : 1 }]}>
        <Icon name="play" size={24} color={c.accent} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg, gap: spacing.md },
  day: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  // Kein Innenabstand an der Karte selbst: Android rechnet „100 %“ des Verlaufs sonst abzüglich des Abstands.
  hero: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#F8702A' },
  heroContent: { minHeight: 116, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroButton: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  routine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg, paddingRight: spacing.md },
  play: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
