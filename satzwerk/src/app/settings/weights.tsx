import { router } from 'expo-router';
import { useState } from 'react';

import { FormScrollView, KeyboardScreen } from '@/components/form-scroll';
import { AppText, Card, Chip, ChipRow, ListRow, SectionHeader } from '@/components/ui';
import { DumbbellStock, KettlebellStock } from '@/components/weight-stock';
import { saveProfile } from '@/db/repo/equipment';
import type { EquipmentProfileRow } from '@/db/schema';
import { type EquipmentConfig, parseEquipmentConfig } from '@/domain/equipment';
import { useEquipmentProfiles } from '@/hooks/use-equipment';
import { useSettings } from '@/stores/settings';
import { spacing } from '@/theme/colors';

export default function WeightsScreen() {
  const profiles = useEquipmentProfiles();
  const { activeProfileId, setActiveProfileId } = useSettings();
  const profile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0];
  if (!profile) return null;
  return (
    <KeyboardScreen>
      <FormScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: 48 }}>
        <AppText muted>Diese Gewichte bekommst du beim Training zur Auswahl. Auch Vorschläge, Aufwärmsätze und 1RM-Empfehlungen nutzen nur sie.</AppText>
        {profiles.length > 1 && (
          <>
            <SectionHeader>Wo trainierst du?</SectionHeader>
            <ChipRow>
              {profiles.map((p) => (
                <Chip key={p.id} label={p.name} selected={p.id === profile.id} onPress={() => setActiveProfileId(p.id)} />
              ))}
            </ChipRow>
          </>
        )}
        <Stock key={profile.id} profile={profile} />
        <SectionHeader>Mehr</SectionHeader>
        <Card style={{ paddingVertical: spacing.xs }}>
          <ListRow
            icon="tune-variant"
            title="Langhantel, Scheiben & eigene Geräte"
            subtitle={`Profil „${profile.name}“ bearbeiten`}
            onPress={() => router.push({ pathname: '/settings/equipment/[id]', params: { id: profile.id } })}
          />
        </Card>
      </FormScrollView>
    </KeyboardScreen>
  );
}

/** Speichert jede Änderung sofort. */
function Stock({ profile }: { profile: EquipmentProfileRow }) {
  const [cfg, setCfg] = useState<EquipmentConfig>(() => parseEquipmentConfig(profile.config));
  const update = (patch: Partial<EquipmentConfig>, gear: 'kettlebell' | 'dumbbell') => {
    // Wer Gewichte auswählt, hat das Gerät auch.
    const available = cfg.available.includes(gear) ? cfg.available : [...cfg.available, gear];
    const next = { ...cfg, ...patch, available };
    setCfg(next);
    void saveProfile(profile.id, profile.name, next);
  };
  return (
    <>
      <SectionHeader>Kettlebells</SectionHeader>
      <KettlebellStock weights={cfg.kettlebells} onChange={(kettlebells) => update({ kettlebells }, 'kettlebell')} />
      <SectionHeader>Kurzhanteln</SectionHeader>
      <DumbbellStock value={cfg.dumbbells} onChange={(dumbbells) => update({ dumbbells }, 'dumbbell')} />
      <AppText variant="caption" muted>
        Änderungen werden sofort gespeichert.
      </AppText>
    </>
  );
}
