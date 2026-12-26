import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { AUTO_BACKUP_KEEP, type AutoBackupConfig, type AutoBackupEvery, folderLabel } from '@/domain/backup';
import { autoBackupSupported, chooseAutoBackupFolder, disableAutoBackup, readAutoBackup, runAutoBackup, setAutoBackupEvery } from '@/lib/auto-backup';
import { notify } from '@/lib/confirm';
import { spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { AppText, Button, Card, SectionHeader, Segmented } from './ui';

/** Automatische Sicherung in einen selbst gewählten Ordner auf dem Handy. */
export function AutoBackupSection({ onBackup }: { onBackup: (at: number) => void }) {
  const c = useColors();
  const [cfg, setCfg] = useState<AutoBackupConfig | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => setCfg(await readAutoBackup()), []);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  async function backupNow() {
    setBusy(true);
    try {
      const ok = await runAutoBackup();
      const next = await readAutoBackup();
      setCfg(next);
      if (ok && next?.lastAt && !next.withoutMedia) onBackup(next.lastAt);
    } finally {
      setBusy(false);
    }
  }

  async function choose() {
    try {
      if (!(await chooseAutoBackupFolder())) return;
      await refresh();
      await backupNow();
    } catch (e) {
      notify('Ordner nicht nutzbar', `${e instanceof Error ? e.message : 'Unbekannter Fehler'} – wähle bitte einen anderen Ordner.`);
    }
  }

  return (
    <>
      <SectionHeader>Automatisch sichern</SectionHeader>
      {!autoBackupSupported ? (
        <AppText muted>Automatische Backups gibt es nur in der Android-App.</AppText>
      ) : !cfg ? (
        <>
          <AppText muted>
            Wähle einmal einen Ordner auf deinem Handy, z. B. „Dokumente/Satzwerk“. Satzwerk legt dort regelmäßig eine Sicherung ab und behält die letzten {AUTO_BACKUP_KEEP}.
          </AppText>
          <Button title="Ordner wählen und einschalten" icon="folder-sync-outline" variant="secondary" onPress={() => void choose()} />
        </>
      ) : (
        <Card>
          <Segmented<AutoBackupEvery>
            options={[
              { value: 'day', label: 'Täglich' },
              { value: 'week', label: 'Wöchentlich' },
            ]}
            value={cfg.every}
            onChange={(every) => void setAutoBackupEvery(every).then(refresh)}
          />
          <AppText style={{ fontWeight: '600' }}>Ordner: {folderLabel(cfg.uri)}</AppText>
          <AppText variant="caption" muted>
            {busy
              ? 'Sichere gerade …'
              : cfg.lastAt
                ? `Zuletzt am ${new Date(cfg.lastAt).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`
                : 'Noch keine automatische Sicherung'}
            {' · beim Öffnen der App oder nach einem Workout'}
          </AppText>
          {cfg.error && <AppText style={{ color: c.danger }}>Die letzte Sicherung ist fehlgeschlagen ({cfg.error}). Wähle den Ordner neu.</AppText>}
          {cfg.withoutMedia && !cfg.error && (
            <AppText style={{ color: c.danger }}>Deine Fotos sind zusammen zu groß für die automatische Sicherung. Sichere sie weiter mit „Backup erstellen“.</AppText>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <Button title="Jetzt sichern" small disabled={busy} onPress={() => void backupNow()} />
            <Button title="Ordner ändern" small variant="secondary" disabled={busy} onPress={() => void choose()} />
            <Button title="Ausschalten" small variant="ghost" disabled={busy} onPress={() => void disableAutoBackup().then(refresh)} />
          </View>
        </Card>
      )}
      <AppText variant="caption" muted>
        Diese Dateien liegen auf deinem Handy. Geht es verloren, hilft nur eine Kopie woanders, z. B. in Google Drive.
      </AppText>
    </>
  );
}
