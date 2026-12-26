import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { planSentence } from '@/domain/woop';
import type { WoopWithLogs } from '@/hooks/use-woops';
import { spacing } from '@/theme/colors';

import { AppText, Button, Card } from './ui';

/** Plan mit direktem Einstieg in die Vorstellungsübung. */
export function WoopCard({ w }: { w: WoopWithLogs }) {
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Mentaltraining ${w.wish} öffnen`}
        onPress={() => router.push({ pathname: '/mental/[id]', params: { id: w.id } })}
        style={({ pressed }) => ({ gap: spacing.xs, opacity: pressed ? 0.6 : 1 })}>
        <AppText variant="caption" muted numberOfLines={2}>
          {w.wish}
        </AppText>
        <AppText style={{ fontWeight: '700' }}>{planSentence(w.whenText, w.thenText)}</AppText>
      </Pressable>
      {!w.doneAt && (
        <View style={{ flexDirection: 'row' }}>
          <Button
            title={w.today?.practiced ? 'Heute geübt' : 'Vorstellen · 2 min'}
            icon={w.today?.practiced ? 'check' : 'head-heart-outline'}
            variant="secondary"
            small
            onPress={() => router.push({ pathname: '/mental/practice', params: { id: w.id } })}
          />
        </View>
      )}
    </Card>
  );
}
