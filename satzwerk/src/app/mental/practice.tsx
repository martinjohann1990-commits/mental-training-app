import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ProgressBar } from '@/components/habits-goals';
import { AppText, Button, EmptyState } from '@/components/ui';
import { logWoop } from '@/db/repo/woops';
import { practiceSteps } from '@/domain/woop';
import { useKeepScreenOn } from '@/hooks/use-keep-screen-on';
import { useWoops, type WoopWithLogs } from '@/hooks/use-woops';
import { buzz } from '@/lib/rest-alerts';
import { spacing } from '@/theme/colors';

export default function PracticeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { woops, day, loaded } = useWoops();
  const w = woops.find((x) => x.id === id);
  if (!loaded) return null;
  if (!w) return <EmptyState icon="alert-circle-outline" title="Nicht gefunden" />;
  return <Practice w={w} day={day} />;
}

/** Geführte Vorstellung: vier ruhige Schritte, die von selbst weitergehen. */
function Practice({ w, day }: { w: WoopWithLogs; day: string }) {
  const [steps] = useState(() => practiceSteps(w));
  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  useKeepScreenOn();
  const step = steps[index];
  const last = index === steps.length - 1;
  const finished = last && elapsed >= step.seconds;

  useEffect(() => {
    if (finished) return;
    const startedAt = Date.now() - elapsed * 1000;
    const t = setInterval(() => {
      const s = (Date.now() - startedAt) / 1000;
      if (s < step.seconds) {
        setElapsed(s);
        return;
      }
      buzz('tick');
      if (last) setElapsed(step.seconds);
      else {
        setIndex(index + 1);
        setElapsed(0);
      }
    }, 250);
    return () => clearInterval(t);
    // Läuft je Schritt einmal; `elapsed` ist dabei immer 0.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, finished]);

  async function finish() {
    await logWoop(w.id, day, { practiced: true });
    router.back();
  }

  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, padding: spacing.xl, gap: spacing.xl, justifyContent: 'center' }}>
      <Stack.Screen options={{ title: 'Vorstellen' }} />
      <View style={{ gap: spacing.md }}>
        <AppText variant="label" accent>
          {step.title}
        </AppText>
        <AppText variant="title">{step.text}</AppText>
        <AppText muted>{step.hint}</AppText>
      </View>
      <ProgressBar value={Math.min(1, elapsed / step.seconds)} done={finished} />
      {last ? (
        <Button title="Fertig" icon="check" onPress={() => void finish()} />
      ) : (
        <Button
          title="Weiter"
          variant="secondary"
          onPress={() => {
            setIndex(index + 1);
            setElapsed(0);
          }}
        />
      )}
    </ScrollView>
  );
}
