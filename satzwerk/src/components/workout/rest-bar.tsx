import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatDuration } from '@/domain/units';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { AppText } from '../ui';

/** Sekündlich aktualisierte "jetzt"-Zeit. */
export function useNow(intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function RestBar({
  rest,
  onAdjust,
  onSkip,
  onOpen,
}: {
  rest: { endsAt: number; total: number };
  onAdjust: (delta: number) => void;
  onSkip: () => void;
  /** Außerhalb des Workout-Bildschirms: Antippen öffnet das Workout. */
  onOpen?: () => void;
}) {
  const c = useColors();
  const now = useNow();
  const remaining = Math.max(0, Math.ceil((rest.endsAt - now) / 1000));
  const progress = rest.total > 0 ? Math.min(1, remaining / rest.total) : 0;

  return (
    <View style={[styles.bar, { backgroundColor: c.surfaceAlt, borderColor: c.border }]}>
      <View style={[styles.progress, { backgroundColor: c.accentMuted, width: `${progress * 100}%` }]} />
      <Pressable accessibilityRole="button" accessibilityLabel="Pause um 15 Sekunden verkürzen" onPress={() => onAdjust(-15)} style={styles.btn}>
        <AppText style={{ fontWeight: '700' }}>−15</AppText>
      </Pressable>
      <Pressable disabled={!onOpen} accessibilityRole={onOpen ? 'button' : undefined} accessibilityLabel={onOpen ? 'Zum laufenden Workout' : undefined} onPress={onOpen} style={{ flex: 1, alignItems: 'center' }}>
        <AppText variant="caption" muted>
          {onOpen ? 'Pause · zum Workout' : 'Pause'}
        </AppText>
        <AppText accessibilityLiveRegion="polite" style={{ fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
          {formatDuration(remaining)}
        </AppText>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Pause um 15 Sekunden verlängern" onPress={() => onAdjust(15)} style={styles.btn}>
        <AppText style={{ fontWeight: '700' }}>+15</AppText>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Pause überspringen" onPress={onSkip} style={[styles.btn, { backgroundColor: c.accent }]}>
        <AppText style={{ fontWeight: '800', color: c.onAccent }}>Weiter</AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  progress: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  btn: { paddingHorizontal: spacing.md, paddingVertical: 10, borderRadius: radius.md },
});
