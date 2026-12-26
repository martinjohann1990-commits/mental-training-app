import { Directory, File } from 'expo-file-system';
import { Platform } from 'react-native';

import { deleteSetting, readSetting, writeSetting } from '@/db/repo/settings';
import { AUTO_BACKUP_KEEP, AUTO_BACKUP_MAX_MEDIA, AUTO_BACKUP_PREFIX, type AutoBackupConfig, autoBackupDue, type AutoBackupEvery, autoBackupFileName, parseAutoBackup } from '@/domain/backup';
import { useActiveWorkout } from '@/stores/active-workout';

import { createBackupZip } from './backup';

const KEY = 'autoBackup';

/** Die Ordnerauswahl mit dauerhafter Freigabe gibt es nur in der Android-App. */
export const autoBackupSupported = Platform.OS === 'android';

export const readAutoBackup = async (): Promise<AutoBackupConfig | null> => parseAutoBackup(await readSetting(KEY));

const patch = async (p: Partial<AutoBackupConfig>) => {
  // Neu lesen: Während der Sicherung kann die Einstellung geändert oder ausgeschaltet worden sein.
  const cfg = await readAutoBackup();
  if (cfg) await writeSetting(KEY, { ...cfg, ...p });
};

/** Ordner auswählen lassen und einschalten. false = abgebrochen. */
export async function chooseAutoBackupFolder(): Promise<boolean> {
  let uri: string;
  try {
    uri = (await Directory.pickDirectoryAsync()).uri;
  } catch (e) {
    if (/cancel/i.test(`${(e as { code?: string }).code ?? ''} ${e instanceof Error ? e.message : ''}`)) return false;
    throw e;
  }
  const before = await readAutoBackup();
  await writeSetting(KEY, { uri, every: before?.every ?? 'week', files: before?.files ?? [], lastAt: null, lastTryAt: null, error: null, withoutMedia: false } satisfies AutoBackupConfig);
  return true;
}

export const setAutoBackupEvery = (every: AutoBackupEvery) => patch({ every });
export const disableAutoBackup = () => deleteSetting(KEY);

/** Löscht nur selbst angelegte Sicherungsdateien. `exists` ist nur bei echten Dateien wahr, nie bei Ordnern. */
function removeOwnFile(uri: string): void {
  if (!decodeURIComponent(uri).includes(AUTO_BACKUP_PREFIX)) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Vom Nutzer verschoben oder gelöscht – ignorieren.
  }
}

let running: Promise<boolean> | null = null;

async function run(): Promise<boolean> {
  const cfg = await readAutoBackup();
  if (!cfg) return false;
  const now = Date.now();
  // Vor dem Start merken: Bricht die App dabei ab, wird nicht bei jedem Öffnen erneut versucht.
  await patch({ lastTryAt: now });
  let file: File | null = null;
  try {
    const { zip, withoutMedia } = await createBackupZip(now, AUTO_BACKUP_MAX_MEDIA);
    file = new Directory(cfg.uri).createFile(autoBackupFileName(now), 'application/zip');
    file.write(zip);
    const files = [...cfg.files, file.uri];
    files.slice(0, -AUTO_BACKUP_KEEP).forEach(removeOwnFile);
    await patch({ files: files.slice(-AUTO_BACKUP_KEEP), lastAt: now, error: null, withoutMedia });
    // Ohne Fotos ist die Sicherung unvollständig, dann erinnert die App weiter an ein manuelles Backup.
    if (!withoutMedia) await writeSetting('lastBackupAt', now);
    return true;
  } catch (e) {
    if (file) removeOwnFile(file.uri);
    await patch({ error: e instanceof Error ? e.message : 'Unbekannter Fehler' });
    return false;
  }
}

/** Jetzt sichern. Gleichzeitige Aufrufe teilen sich einen Durchlauf. */
export function runAutoBackup(): Promise<boolean> {
  running ??= run().finally(() => {
    running = null;
  });
  return running;
}

/** Beim Öffnen der App und nach einem Workout; nie während eines laufenden Workouts. */
export async function runAutoBackupIfDue(): Promise<void> {
  if (!autoBackupSupported || useActiveWorkout.getState().draft) return;
  const cfg = await readAutoBackup();
  if (cfg && autoBackupDue(cfg, Date.now())) await runAutoBackup();
}
