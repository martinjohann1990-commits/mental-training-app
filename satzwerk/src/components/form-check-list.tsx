import { router } from 'expo-router';
import { View } from 'react-native';

import type { FormCheckRow } from '@/db/schema';
import { cleanReps } from '@/domain/form/report';
import { spacing } from '@/theme/colors';

import { Card, Divider, ListRow } from './ui';

/** Frühere Technik-Checks, neueste zuerst. */
export function FormCheckList({ checks, nameOf }: { checks: FormCheckRow[]; nameOf?: (exerciseId: string) => string }) {
  return (
    <Card style={{ paddingVertical: spacing.xs }}>
      {checks.map((f, i) => {
        const date = f.createdAt.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
        const clean = `${cleanReps(f.result)} von ${f.result.reps.length} Wdh. ohne Auffälligkeit`;
        return (
          <View key={f.id}>
            {i > 0 && <Divider />}
            <ListRow
              icon={f.result.findings.length === 0 ? 'check-circle-outline' : 'human-male-board'}
              title={nameOf ? nameOf(f.exerciseId) : date}
              subtitle={nameOf ? `${date} · ${clean}` : clean}
              onPress={() => router.push({ pathname: '/form/[id]', params: { id: f.id } })}
            />
          </View>
        );
      })}
    </Card>
  );
}
