import { Tabs } from 'expo-router';
import { Platform } from 'react-native';

import { AppText, Icon } from '@/components/ui';
import { useColors } from '@/theme/use-theme';

export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: c.background },
        headerShadowVisible: false,
        headerTintColor: c.text,
        headerTitleStyle: { fontWeight: '800', fontSize: 22 },
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border, ...(Platform.OS === 'web' ? { height: 62 } : null) },
        tabBarLabelStyle: { fontWeight: '700', fontSize: 11 },
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.textMuted,
        sceneStyle: { backgroundColor: c.background },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Training',
          headerTitle: () => (
            <AppText variant="title">
              Satz
              <AppText variant="title" accent>
                werk
              </AppText>
            </AppText>
          ),
          tabBarIcon: ({ color, size }) => <Icon name="dumbbell" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Verlauf',
          tabBarIcon: ({ color, size }) => <Icon name="history" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="exercises"
        options={{
          title: 'Übungen',
          tabBarIcon: ({ color, size }) => <Icon name="format-list-bulleted" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Statistik',
          tabBarIcon: ({ color, size }) => <Icon name="chart-line" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profil',
          tabBarIcon: ({ color, size }) => <Icon name="account-circle-outline" color={color as string} size={size} />,
        }}
      />
    </Tabs>
  );
}
