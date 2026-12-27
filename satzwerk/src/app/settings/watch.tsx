import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { AppText, Button, Card, Icon, SectionHeader } from '@/components/ui';
import { syncWatchNow, watchStatus, type WatchStatus, watchSupported } from '@/lib/watch-sync';
import { notify } from '@/lib/confirm';
import { showSnack } from '@/stores/snackbar';
import { spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

const FEATURES = [
  'Routine direkt am Handgelenk starten',
  'Sätze abhaken, Gewicht und Wiederholungen mit der Krone ändern',
  'Pause läuft auf der Uhr mit und meldet sich per Vibration',
  'Workout beenden – gespeichert wird hier am Handy',
];

function statusText(s: WatchStatus): { title: string; text: string; ok: boolean } {
  if (!s.available) return { ok: false, title: 'Keine Uhr gefunden', text: 'Dafür braucht es die App „Pixel Watch“ bzw. Wear OS und eine gekoppelte Uhr.' };
  const ready = s.watches.find((w) => w.installed);
  if (ready) return { ok: true, title: `${ready.name} ist verbunden`, text: 'Satzwerk ist auf der Uhr installiert.' };
  const [watch] = s.watches;
  if (watch) return { ok: false, title: `${watch.name} ist verbunden`, text: 'Satzwerk fehlt dort noch. Installiere die Uhr-App wie unten beschrieben.' };
  return { ok: false, title: 'Uhr gerade nicht erreichbar', text: 'Änderungen von der Uhr kommen an, sobald sie wieder verbunden ist.' };
}

export default function WatchScreen() {
  const c = useColors();
  const [status, setStatus] = useState<WatchStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void watchStatus()
        .catch(() => ({ available: false, watches: [] }))
        .then((s) => !cancelled && setStatus(s));
      return () => {
        cancelled = true;
      };
    }, []),
  );

  async function sync() {
    setBusy(true);
    try {
      await syncWatchNow();
      setStatus(await watchStatus());
      showSnack('Routinen und Workout an die Uhr übertragen');
    } catch (e) {
      notify('Abgleich fehlgeschlagen', e instanceof Error ? e.message : 'Bitte versuche es noch einmal.');
    } finally {
      setBusy(false);
    }
  }

  const info = status && statusText(status);
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
      {info && (
        <Card style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <Icon name={info.ok ? 'watch-variant' : 'watch-import'} color={info.ok ? c.success : c.textMuted} size={28} />
            <View style={{ flex: 1 }}>
              <AppText style={{ fontWeight: '700' }}>{info.title}</AppText>
              <AppText variant="caption" muted>
                {info.text}
              </AppText>
            </View>
          </View>
          {watchSupported() && status.available && (
            <Button title={busy ? 'Überträgt …' : 'Jetzt abgleichen'} icon="sync" variant="secondary" disabled={busy} onPress={() => void sync()} />
          )}
        </Card>
      )}

      <SectionHeader>Das kann die Uhr-App</SectionHeader>
      <Card style={{ gap: spacing.sm }}>
        {FEATURES.map((f) => (
          <View key={f} style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Icon name="check" size={18} color={c.success} />
            <AppText style={{ flex: 1 }}>{f}</AppText>
          </View>
        ))}
        <AppText variant="caption" muted>
          Die Uhr funktioniert auch ohne Handy in der Nähe. Alles, was du dort einträgst, übernimmt Satzwerk beim nächsten Kontakt – spätestens, wenn du die App am Handy öffnest.
        </AppText>
      </Card>

      <SectionHeader>Installieren</SectionHeader>
      <Card style={{ gap: spacing.sm }}>
        <AppText>
          Die Uhr-App ist eine eigene APK. Sie gehört auf die Uhr, nicht aufs Handy. Schalte dafür auf der Uhr die Entwickleroptionen ein (Einstellungen → System → Info → Versionen → siebenmal auf „Build-Nummer“
          tippen) und dort „Debugging über WLAN“.
        </AppText>
        <AppText variant="caption" muted>
          Handy bzw. Rechner und Uhr müssen im selben WLAN sein. Schalte das Debugging danach wieder aus, das schont den Akku.
        </AppText>
      </Card>
    </ScrollView>
  );
}
