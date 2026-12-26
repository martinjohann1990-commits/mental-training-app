import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useActiveWorkout } from '@/stores/active-workout';
import { useSnackbar } from '@/stores/snackbar';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { AppText } from './ui';
import { useFloatingBottom } from './workout/rest-host';

export function SnackbarHost() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottom = useFloatingBottom();
  const { snack, hide } = useSnackbar();
  // Über der Pausenleiste bzw. Tab-Leiste anzeigen.
  const resting = useActiveWorkout((s) => !!s.draft?.rest);

  useEffect(() => {
    if (!snack) return;
    const t = setTimeout(hide, snack.onAction ? 6000 : 2500);
    return () => clearTimeout(t);
  }, [snack, hide]);

  if (!snack) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: resting ? bottom + 84 : insets.bottom + 76 }]}>
      <View accessibilityLiveRegion="polite" style={[styles.bar, { backgroundColor: c.text }]}>
        <AppText style={{ flex: 1, color: c.background, fontWeight: '600' }} numberOfLines={2}>
          {snack.text}
        </AppText>
        {snack.onAction && (
          <Pressable
            accessibilityRole="button"
            hitSlop={12}
            onPress={() => {
              snack.onAction?.();
              hide();
            }}>
            <AppText style={{ color: c.accentOnInverse, fontWeight: '800' }}>{snack.actionLabel ?? 'Rückgängig'}</AppText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center' },
  bar: { width: '100%', maxWidth: 520, flexDirection: 'row', alignItems: 'center', gap: spacing.lg, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: 14, elevation: 6 },
});
