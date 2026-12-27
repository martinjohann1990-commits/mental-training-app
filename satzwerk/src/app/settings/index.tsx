import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { AppText, Button, Card, Chip, ChipRow, Divider, ListRow, Segmented, SectionHeader, ToggleRow } from '@/components/ui';
import { REST_OPTIONS } from '@/components/workout/sheets';
import { dumbbellWeights } from '@/domain/equipment';
import { formatDuration } from '@/domain/units';
import { useActiveEquipment } from '@/hooks/use-equipment';
import { formatDecimal } from '@/lib/number';
import { playSound } from '@/lib/sounds';
import { useSettings } from '@/stores/settings';
import { spacing } from '@/theme/colors';

export default function SettingsScreen() {
  const { unit, theme, setUnit, setTheme, appLock, setAppLock, restSound, setRestSound, defaultRest, setDefaultRest, prefillLast, setPrefillLast, muscleGoals } = useSettings();
  const goalCount = Object.keys(muscleGoals).length;
  const active = useActiveEquipment();
  const list = (w: number[]) => (w.length > 4 ? `${formatDecimal(w[0])}–${formatDecimal(w[w.length - 1])} kg (${w.length})` : `${w.map(formatDecimal).join(', ')} kg`);
  const db = active ? dumbbellWeights(active.config.dumbbells) : [];
  const weightsHint = [active?.config.kettlebells.length ? `Kettlebells ${list(active.config.kettlebells)}` : null, db.length ? `Kurzhanteln ${list(db)}` : null].filter(Boolean).join(' · ') || 'Kettlebell- und Kurzhantel-Stufen';
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}>
      <SectionHeader>Training</SectionHeader>
      <Card style={{ paddingVertical: spacing.xs }}>
        <ListRow icon="kettlebell" title="Meine Gewichte" subtitle={weightsHint} onPress={() => router.push('/settings/weights')} />
        <Divider />
        <ListRow
          icon="toolbox-outline"
          title="Mein Equipment"
          subtitle={active ? `Aktives Profil: ${active.name}` : undefined}
          onPress={() => router.push('/settings/equipment')}
        />
        <Divider />
        <ListRow
          icon="target"
          title="Wochenziele Muskeln"
          subtitle={goalCount ? `Ziele für ${goalCount} ${goalCount === 1 ? 'Muskelgruppe' : 'Muskelgruppen'}` : 'Sätze pro Woche je Muskelgruppe'}
          onPress={() => router.push('/muscle-goals')}
        />
        <Divider />
        <ToggleRow label="Letzte Gewichte vorausfüllen" hint="Beim Start einer Routine stehen die Gewichte vom letzten Mal schon drin" value={prefillLast} onChange={setPrefillLast} />
        <Divider />
        <ListRow icon="watch-variant" title="Pixel Watch" subtitle="Sätze und Pausen am Handgelenk" onPress={() => router.push('/settings/watch')} />
      </Card>

      <SectionHeader>Einheiten</SectionHeader>
      <Card>
        <Segmented
          options={[
            { value: 'kg', label: 'kg / cm' },
            { value: 'lbs', label: 'lbs / in' },
          ]}
          value={unit}
          onChange={setUnit}
        />
        <AppText variant="caption" muted>
          Gespeichert wird intern immer in kg – die Umrechnung betrifft nur die Anzeige.
        </AppText>
      </Card>

      <SectionHeader>Darstellung</SectionHeader>
      <Card>
        <Segmented
          options={[
            { value: 'dark', label: 'Dunkel' },
            { value: 'light', label: 'Hell' },
            { value: 'system', label: 'System' },
          ]}
          value={theme}
          onChange={setTheme}
        />
      </Card>

      <SectionHeader>Pausentimer</SectionHeader>
      <Card>
        <ToggleRow
          label="Signalton"
          hint="3-2-1-Ticks und Ton am Pausenende (zusätzlich Vibration). Bei gesperrtem Handy meldet sich die Benachrichtigung."
          value={restSound}
          onChange={setRestSound}
        />
        <AppText style={{ fontWeight: '600' }}>Standard-Pause für neue Übungen</AppText>
        <ChipRow>
          {REST_OPTIONS.map((sec) => (
            <Chip key={sec} label={sec === 0 ? 'Aus' : formatDuration(sec)} selected={defaultRest === sec} onPress={() => setDefaultRest(sec)} />
          ))}
        </ChipRow>
        <Button title="Ton testen" icon="volume-high" variant="secondary" small onPress={() => playSound('end', true)} />
        <AppText variant="caption" muted>
          Der Ton nutzt die Medienlautstärke deines Handys.
        </AppText>
      </Card>

      <SectionHeader>Privatsphäre</SectionHeader>
      <Card>
        <AppText style={{ fontWeight: '600' }}>App-Sperre</AppText>
        <Segmented
          options={[
            { value: 'off', label: 'Aus' },
            { value: 'photos', label: 'Fototagebuch' },
            { value: 'app', label: 'Ganze App' },
          ]}
          value={appLock}
          onChange={setAppLock}
        />
        <AppText variant="caption" muted>
          Entsperren per Fingerabdruck, Gesicht oder Geräte-PIN. Die Sperre greift wieder, sobald die App im Hintergrund war.
        </AppText>
      </Card>

      <SectionHeader>Daten</SectionHeader>
      <Card style={{ paddingVertical: spacing.xs }}>
        <ListRow icon="archive-outline" title="Backup & Wiederherstellung" subtitle="Alle Daten und Fotos als ZIP, auch automatisch" onPress={() => router.push('/settings/backup')} />
      </Card>

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}
