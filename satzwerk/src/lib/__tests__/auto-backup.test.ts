/** Automatisches Backup gegen ein nachgebautes Dateisystem: Ordner enthält auch fremde Dateien. */
const mockSettings = new Map<string, unknown>();
const mockFiles = new Map<string, Uint8Array>();
const mockState = { failWrite: false, failCreate: false, withoutMedia: false, draft: null as unknown };
const DIR = 'content://docs/tree/primary%3ADokumente/';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/db/repo/settings', () => ({
  readSetting: async (k: string) => mockSettings.get(k) ?? null,
  writeSetting: async (k: string, v: unknown) => void mockSettings.set(k, JSON.parse(JSON.stringify(v))),
  deleteSetting: async (k: string) => void mockSettings.delete(k),
}));
jest.mock('@/stores/active-workout', () => ({ useActiveWorkout: { getState: () => ({ draft: mockState.draft }) } }));
jest.mock('../backup', () => ({ createBackupZip: async () => ({ zip: new Uint8Array([1, 2, 3]), counts: {}, withoutMedia: mockState.withoutMedia }) }));
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    write(b: Uint8Array) {
      if (mockState.failWrite) throw new Error('Speicher voll');
      mockFiles.set(this.uri, b);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  }
  class Directory {
    static async pickDirectoryAsync() {
      return new Directory('content://docs/tree/primary%3ADokumente/');
    }
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    createFile(name: string) {
      if (mockState.failCreate) throw new Error('Kein Zugriff');
      const f = new File(`${this.uri}document/${encodeURIComponent(name)}`);
      mockFiles.set(f.uri, new Uint8Array());
      return f;
    }
  }
  return { File, Directory };
});

// eslint-disable-next-line import/first
import { chooseAutoBackupFolder, disableAutoBackup, readAutoBackup, runAutoBackup, runAutoBackupIfDue } from '../auto-backup';

const foreign = `${DIR}document/steuer.pdf`;
const own = () => [...mockFiles.keys()].filter((k) => k.includes('satzwerk-auto-'));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-01T10:00:00') });
  mockSettings.clear();
  mockFiles.clear();
  mockFiles.set(foreign, new Uint8Array([9]));
  Object.assign(mockState, { failWrite: false, failCreate: false, withoutMedia: false, draft: null });
});
afterEach(() => jest.useRealTimers());

const nextDays = (n: number) => jest.setSystemTime(Date.now() + n * 86_400_000);

describe('automatisches Backup', () => {
  it('ohne gewählten Ordner passiert nichts', async () => {
    await runAutoBackupIfDue();
    expect(own()).toHaveLength(0);
  });

  it('sichert wöchentlich, behält 5 Dateien und lässt fremde Dateien in Ruhe', async () => {
    expect(await chooseAutoBackupFolder()).toBe(true);
    for (let i = 0; i < 8; i++) {
      await runAutoBackupIfDue();
      await runAutoBackupIfDue();
      nextDays(7);
    }
    expect(own()).toHaveLength(5);
    expect(own()[0]).toContain('2026-12-22');
    expect(mockFiles.has(foreign)).toBe(true);
    expect(mockSettings.get('lastBackupAt')).toBe(Date.now() - 7 * 86_400_000);
  });

  it('nicht während eines laufenden Workouts', async () => {
    await chooseAutoBackupFolder();
    mockState.draft = {};
    await runAutoBackupIfDue();
    expect(own()).toHaveLength(0);
  });

  it('Fehler beim Schreiben: keine halbe Datei, Meldung gespeichert, nächster Versuch erst am Folgetag', async () => {
    await chooseAutoBackupFolder();
    mockState.failWrite = true;
    expect(await runAutoBackup()).toBe(false);
    expect(own()).toHaveLength(0);
    expect((await readAutoBackup())?.error).toBe('Speicher voll');
    expect(mockSettings.has('lastBackupAt')).toBe(false);
    mockState.failWrite = false;
    await runAutoBackupIfDue();
    expect(own()).toHaveLength(0);
    nextDays(1);
    await runAutoBackupIfDue();
    expect(own()).toHaveLength(1);
    expect((await readAutoBackup())?.error).toBeNull();
  });

  it('Ordner nicht erreichbar: alte Sicherungen bleiben bekannt', async () => {
    await chooseAutoBackupFolder();
    await runAutoBackup();
    mockState.failCreate = true;
    expect(await runAutoBackup()).toBe(false);
    expect((await readAutoBackup())?.files).toHaveLength(1);
    expect(own()).toHaveLength(1);
  });

  it('ohne Fotos gilt es nicht als vollständiges Backup', async () => {
    await chooseAutoBackupFolder();
    mockState.withoutMedia = true;
    await runAutoBackup();
    expect((await readAutoBackup())?.withoutMedia).toBe(true);
    expect(mockSettings.has('lastBackupAt')).toBe(false);
  });

  it('gleichzeitige Aufrufe erzeugen nur eine Datei; Ausschalten während der Sicherung bleibt aus', async () => {
    await chooseAutoBackupFolder();
    const both = [runAutoBackup(), runAutoBackup()];
    await disableAutoBackup();
    await Promise.all(both);
    expect(own().length).toBeLessThanOrEqual(1);
    expect(await readAutoBackup()).toBeNull();
  });
});
