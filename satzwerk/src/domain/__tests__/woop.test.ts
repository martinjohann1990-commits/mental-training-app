import { OBSTACLES, planSentence, practiceSteps, validateStep, validateWoop, type WoopInput, woopStats } from '../woop';

const w: WoopInput = { wish: '3× pro Woche trainieren', outcome: 'Mehr Energie', obstacle: 'Müde', whenText: 'ich müde bin', thenText: 'mache ich nur einen Satz', reminderTime: null };

describe('WOOP', () => {
  it('baut den Wenn-dann-Satz, auch wenn die Wörter schon getippt wurden', () => {
    expect(planSentence('ich müde bin', 'mache ich einen Satz')).toBe('Wenn ich müde bin, dann mache ich einen Satz.');
    expect(planSentence(' Wenn ich müde bin, ', 'dann mache ich einen Satz.')).toBe('Wenn ich müde bin, dann mache ich einen Satz.');
    expect(planSentence('wenngleich ich will', 'danne')).toBe('Wenn wenngleich ich will, dann danne.');
  });
  it('prüft jeden Schritt', () => {
    expect(validateWoop(w)).toBeNull();
    expect(validateStep('wish', { ...w, wish: ' ' })).toContain('Wunsch');
    expect(validateWoop({ ...w, outcome: '' })).toContain('Schönste');
    expect(validateWoop({ ...w, whenText: 'Wenn' })).toContain('wann');
    expect(validateWoop({ ...w, thenText: 'dann ' })).toContain('was du dann');
    expect(validateWoop({ ...w, reminderTime: '25:00' })).toContain('HH:MM');
    expect(validateWoop({ ...w, reminderTime: '7:30' })).toBeNull();
  });
  it('Beispiele sind vollständig', () => {
    for (const o of OBSTACLES) expect(validateWoop({ ...w, ...o })).toBeNull();
    expect(practiceSteps(w)).toHaveLength(4);
    expect(practiceSteps(w)[3].text).toMatch(/^Wenn ich müde bin, dann/);
  });
  it('zählt nur Tage, an denen das Hindernis da war', () => {
    expect(
      woopStats([
        { day: '1', practiced: true, outcome: 'used' },
        { day: '2', practiced: false, outcome: 'missed' },
        { day: '3', practiced: true, outcome: 'none' },
        { day: '4', practiced: true, outcome: null },
      ]),
    ).toEqual({ practiced: 3, used: 1, faced: 2 });
  });
});
