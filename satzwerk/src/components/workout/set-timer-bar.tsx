import { Pressable, StyleSheet, View } from 'react-native';

import { formatDuration } from '@/domain/units';
import { type SetTimer, setTimerSeconds } from '@/domain/workout';
import { useActiveWorkout } from '@/stores/active-workout';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { AppText, Icon } from '../ui';
import { useNow } from './rest-bar';

/** Laufende Satz-Uhr: zählt hoch, bei Halteübungen mit Vorgabe herunter. */
export function SetTimerBar({ timer, name, onOpen }: { timer: SetTimer; name: string; onOpen?: () => void }) {
  const c = useColors();
  const now = useNow();
  const { pauseSetTimer, cancelSetTimer, finishSetTimer } = useActiveWorkout.getState();
  const elapsed = Math.floor(setTimerSeconds(timer, now));
  const { target } = timer;
  const shown = timer.autoStop && target ? Math.max(0, target - elapsed) : elapsed;
  const paused = timer.pausedAt !== null;
  return (
    <View style={[styles.bar, { backgroundColor: c.surfaceAlt, borderColor: c.accent }]}>
      {!!target && <View style={[styles.progress, { backgroundColor: c.accentMuted, width: `${Math.min(1, elapsed / target) * 100}%` }]} />}
      <Pressable accessibilityRole="button" accessibilityLabel="Stoppuhr abbrechen" onPress={cancelSetTimer} style={styles.btn}>
        <Icon name="close" size={20} color={c.textMuted} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={paused ? 'Stoppuhr fortsetzen' : 'Stoppuhr anhalten'} onPress={pauseSetTimer} style={styles.btn}>
        <Icon name={paused ? 'play' : 'pause'} size={22} />
      </Pressable>
      <Pressable disabled={!onOpen} onPress={onOpen} accessibilityRole={onOpen ? 'button' : undefined} style={{ flex: 1, alignItems: 'center' }}>
        <AppText variant="caption" muted numberOfLines={1}>
          {paused ? 'Angehalten' : name}
          {target && !timer.autoStop ? ` · Ziel ${formatDuration(target)}` : ''}
        </AppText>
        <AppText accessibilityLabel={`Satzzeit ${formatDuration(shown)}`} style={{ fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
          {formatDuration(shown)}
        </AppText>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Satz fertig" onPress={finishSetTimer} style={[styles.btn, { backgroundColor: c.accent }]}>
        <AppText style={{ fontWeight: '800', color: c.onAccent }}>Fertig</AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden' },
  progress: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  btn: { paddingHorizontal: spacing.md, paddingVertical: 10, borderRadius: radius.md },
});
