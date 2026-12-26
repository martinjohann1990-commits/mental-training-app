import { type AutoBackupConfig, autoBackupDue, autoBackupFileName, folderLabel, parseAutoBackup } from '@/domain/backup';
import { formatStreak } from '@/domain/habits';
import { estimateMinutes } from '@/domain/routine-plan';
import { formatMinutes, formatSets } from '@/domain/units';

const at = (d: string) => new Date(d).getTime();
const cfg = (over: Partial<AutoBackupConfig>): AutoBackupConfig => ({ uri: 'content://x', every: 'week', files: [], lastAt: null, lastTryAt: null, error: null, withoutMedia: false, ...over });

describe('automatische Sicherung', () => {
  const now = at('2026-12-26T08:00:00');
  it('fällig: nie gesichert, täglich nach Kalendertag, wöchentlich nach 7 Tagen', () => {
    expect(autoBackupDue(cfg({}), now)).toBe(true);
    expect(autoBackupDue(cfg({ every: 'day', lastAt: at('2026-12-25T23:00:00') }), now)).toBe(true);
    expect(autoBackupDue(cfg({ every: 'day', lastAt: at('2026-12-26T00:10:00') }), now)).toBe(false);
    expect(autoBackupDue(cfg({ lastAt: at('2026-12-20T08:00:00') }), now)).toBe(false);
    expect(autoBackupDue(cfg({ lastAt: at('2026-12-19T22:00:00') }), now)).toBe(true);
  });
  it('höchstens ein Versuch pro Tag, auch nach Absturz oder Fehler', () => {
    expect(autoBackupDue(cfg({ lastTryAt: at('2026-12-26T01:00:00') }), now)).toBe(false);
    expect(autoBackupDue(cfg({ lastTryAt: at('2026-12-25T23:59:00') }), now)).toBe(true);
  });
  it('Uhr war falsch gestellt (letzte Sicherung in der Zukunft)', () => {
    expect(autoBackupDue(cfg({ lastAt: at('2027-06-01T08:00:00') }), now)).toBe(true);
  });
  it('liest nur gültige Einstellungen', () => {
    expect(parseAutoBackup(null)).toBeNull();
    expect(parseAutoBackup({ uri: '' })).toBeNull();
    expect(parseAutoBackup({ uri: 'content://x', every: 'quatsch', files: ['a', 1] })).toEqual(cfg({ files: ['a'] }));
  });
  it('Dateiname und Ordnername', () => {
    expect(autoBackupFileName(at('2026-12-06T09:05:00'))).toBe('satzwerk-auto-2026-12-06-0905.zip');
    expect(folderLabel('content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FSatzwerk/')).toBe('Documents/Satzwerk');
    expect(folderLabel('content://x/tree/%E0%A4%A')).toBe('Gewählter Ordner');
  });
});

describe('Anzeigetexte', () => {
  it('Minuten, Sätze und Serien', () => {
    expect(formatMinutes(4058)).toBe('68 min');
    expect(formatMinutes(5)).toBe('1 min');
    expect(formatSets(1)).toBe('1 Satz');
    expect(formatSets(9.5)).toBe('9,5 Sätze');
    expect(formatStreak(1, 'Tage')).toBe('1 Tag');
    expect(formatStreak(1, 'Wochen')).toBe('1 Woche');
    expect(formatStreak(0, 'Tage')).toBe('0 Tage');
  });
  it('keine erfundene Dauer für Ausdauer ohne Zeitangabe', () => {
    const set = { type: 'normal' as const, weight: null, reps: null, repsRight: null, duration: null, distance: null };
    const ex = (exerciseId: string, sets: object[]) => ({ exerciseId, supersetGroup: null, restSeconds: 0, note: '', interval: null, sets }) as never;
    expect(estimateMinutes([ex('zone2', [set])])).toBeNull();
    expect(estimateMinutes([ex('zone2', [{ ...set, reps: 1 }])], (id) => id === 'zone2')).toBeNull();
    expect(estimateMinutes([ex('zone2', [{ ...set, duration: 2700 }])], (id) => id === 'zone2')).toBe(45);
  });
});
