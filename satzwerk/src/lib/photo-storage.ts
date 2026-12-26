import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { newId } from './id';

/**
 * Fotos liegen im privaten App-Speicher (nicht in der Galerie sichtbar).
 * In der DB steht nur der Dateiname; die volle URI wird zur Laufzeit gebildet,
 * damit sich ein geänderter App-Pfad (z. B. nach Wiederherstellung) nicht auswirkt.
 * Auf dem Web (nur für Tests) wird die Daten-URI direkt gespeichert.
 */
const DIR_NAME = 'photos';

function photoDir(): Directory {
  const dir = new Directory(Paths.document, DIR_NAME);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** Kopiert ein gewähltes/aufgenommenes Bild in den privaten Speicher. Liefert den zu speichernden Wert. */
export async function storePhoto(sourceUri: string, prefix = 'ph_'): Promise<string> {
  if (Platform.OS === 'web') return sourceUri;
  const ext = (sourceUri.split('?')[0].match(/\.(jpe?g|png|heic|webp|mp4|mov|m4v)$/i)?.[1] ?? 'jpg').toLowerCase();
  const name = `${newId(prefix)}.${ext}`;
  const target = new File(photoDir(), name);
  await new File(sourceUri).copy(target);
  return name;
}

/** Gespeicherten Wert → anzeigbare URI. */
export function photoUri(stored: string): string {
  if (Platform.OS === 'web' || stored.includes(':')) return stored;
  return new File(photoDir(), stored).uri;
}

/** Neuer Dateiname im privaten Speicher samt Ziel-URI (für Bilder, die das native Modul selbst schreibt). */
export function newPhotoTarget(prefix: string): { name: string; uri: string } {
  const name = `${newId(prefix)}.jpg`;
  return { name, uri: Platform.OS === 'web' ? name : new File(photoDir(), name).uri };
}

/** Löscht eine zwischengespeicherte Aufnahme. Dateien außerhalb des App-Caches bleiben unberührt. */
export function deleteCachedFile(uri: string): void {
  if (Platform.OS === 'web' || !uri.startsWith(Paths.cache.uri)) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // räumt Android später selbst auf
  }
}

export function deletePhotoFile(stored: string): void {
  if (Platform.OS === 'web' || stored.includes(':')) return;
  try {
    const f = new File(photoDir(), stored);
    if (f.exists) f.delete();
  } catch {
    // Datei fehlt bereits – ignorieren
  }
}

/** Öffnet eine Datei (z. B. Übungsvideo) im System-Viewer. */
export async function openInSystemViewer(stored: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const f = new File(photoDir(), stored);
    if (await f.canPreview()) {
      await f.preview();
      return true;
    }
  } catch {
    // fällt unten auf false zurück
  }
  return false;
}

export function isVideo(stored: string): boolean {
  return /\.(mp4|mov|m4v)$/i.test(stored) || stored.startsWith('data:video');
}

/** Rohdaten einer gespeicherten Datei (für das Backup). null, wenn sie fehlt. */
export async function readStoredFile(stored: string): Promise<Uint8Array | null> {
  if (Platform.OS === 'web' || stored.includes(':')) return null;
  try {
    const f = new File(photoDir(), stored);
    return f.exists ? await f.bytes() : null;
  } catch {
    return null;
  }
}

/** Größe einer gespeicherten Datei in Bytes (0, wenn sie fehlt). */
export function storedFileSize(stored: string): number {
  if (Platform.OS === 'web' || stored.includes(':')) return 0;
  try {
    const f = new File(photoDir(), stored);
    return f.exists ? (f.size ?? 0) : 0;
  } catch {
    return 0;
  }
}

/** Schreibt eine Datei in den privaten Medienordner (beim Wiederherstellen). */
export function writeStoredFile(stored: string, bytes: Uint8Array): void {
  if (Platform.OS === 'web' || stored.includes(':') || stored.includes('/')) return;
  const f = new File(photoDir(), stored);
  if (f.exists) f.delete();
  f.create();
  f.write(bytes);
}
