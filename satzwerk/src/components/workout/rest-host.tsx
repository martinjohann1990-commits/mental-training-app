import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { buzz } from '@/lib/rest-alerts';
import { useActiveWorkout } from '@/stores/active-workout';
import { spacing } from '@/theme/colors';

import { RestBar, useNow } from './rest-bar';

const TABS = ['/', '/history', '/exercises', '/stats', '/profile'];

/** Unterer Abstand für schwebende Leisten: auf den Tabs über der Tab-Leiste. */
export function useFloatingBottom(): number {
  const insets = useSafeAreaInsets();
  const path = usePathname();
  return TABS.includes(path) ? insets.bottom + 70 : Math.max(insets.bottom, spacing.md);
}

/** Wechselt zum laufenden Workout, ohne den Bildschirm doppelt zu öffnen. */
function openWorkout() {
  if (useActiveWorkout.getState().screenOpen) router.dismissTo('/workout/active');
  else router.push('/workout/active');
}

/** Überwacht die Pause in der ganzen App: Töne, automatisches Ende und Leiste außerhalb des Workouts. */
export function RestHost() {
  const rest = useActiveWorkout((s) => s.draft?.rest);
  const { adjustRest, skipRest } = useActiveWorkout.getState();
  const bottom = useFloatingBottom();
  const path = usePathname();
  if (!rest) return null;
  // Der Workout-Bildschirm zeigt seine eigene Leiste; beim Abschließen würde sie nur stören.
  const hidden = path === '/workout/active' || path === '/workout/finish';
  return (
    <>
      <RestAlarm endsAt={rest.endsAt} onEnd={skipRest} />
      {!hidden && (
        <View style={[styles.wrap, { bottom }]}>
          <RestBar rest={rest} onAdjust={adjustRest} onSkip={skipRest} onOpen={openWorkout} />
        </View>
      )}
    </>
  );
}

function RestAlarm({ endsAt, onEnd }: { endsAt: number; onEnd: () => void }) {
  const now = useNow();
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const firedFor = useRef<number | null>(null);
  const lastTick = useRef<number | null>(null);

  useEffect(() => {
    // 3-2-1: kurzer Ton
    if (remaining > 0 && remaining <= 3 && lastTick.current !== remaining) {
      lastTick.current = remaining;
      buzz('tick');
    }
    if (remaining === 0 && firedFor.current !== endsAt) {
      firedFor.current = endsAt;
      // Nur piepen, wenn das Ende gerade erst erreicht wurde (nicht nach Rückkehr aus dem Hintergrund –
      // dann hat bereits die Benachrichtigung mit Ton gemeldet).
      if (Date.now() - endsAt < 3000) buzz('end');
      onEnd();
    }
  }, [remaining, endsAt, onEnd]);
  return null;
}

const styles = StyleSheet.create({ wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg } });
