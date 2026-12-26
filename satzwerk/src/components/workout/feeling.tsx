import { Pressable, View } from 'react-native';

import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { AppText } from '../ui';

export const FEELINGS = ['😫', '😕', '😐', '🙂', '🔥'];
export const ENERGY = ['Leer', 'Müde', 'Okay', 'Gut', 'Top'];

export function Scale({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  const c = useColors();
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="label" muted>
        {label}
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {options.map((o, i) => {
          const v = i + 1;
          const active = value === v;
          return (
            <Pressable
              key={o}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={`${label}: ${v} von 5`}
              onPress={() => onChange(active ? null : v)}
              style={{
                flex: 1,
                alignItems: 'center',
                paddingVertical: 10,
                borderRadius: radius.md,
                backgroundColor: active ? c.accentMuted : c.surfaceAlt,
                borderWidth: 1,
                borderColor: active ? c.accent : 'transparent',
              }}>
              <AppText style={{ fontSize: o.length <= 2 ? 22 : 13, fontWeight: '700' }}>{o}</AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
