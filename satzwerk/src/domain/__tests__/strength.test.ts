import type { HistorySet } from '@/domain/stats';
import {
  currentOneRepMax, FREE_WEIGHT, lastWorkSets, nextHeavier, oneRepMaxTest, recommendWeight, snapDown, suggestSet, warmupPlan, type WeightRule,
} from '@/domain/strength';

const DAY = 86_400_000;
const now = new Date(2026, 11, 26, 12).getTime();
const kb: WeightRule = { options: [12, 16, 24], step: 2.5, min: 0 };
const bar: WeightRule = { options: null, step: 2.5, min: 20 };
const set = (workoutId: string, daysAgo: number, weight: number | null, reps: number, extra: Partial<HistorySet> = {}): HistorySet => ({
  workoutId, startedAt: now - daysAgo * DAY, endedAt: now - daysAgo * DAY, exerciseId: 'x', type: 'normal',
  weight, reps, repsRight: null, duration: null, distance: null, rpe: null, ...extra,
});

describe('Gewichte einrasten', () => {
  it('rundet im Zweifel nach unten, nie unter die leere Stange', () => {
    expect(snapDown(79.5, bar)).toBe(80); // innerhalb der Toleranz von 1 %
    expect(snapDown(79, bar)).toBe(77.5);
    expect(snapDown(77, bar)).toBe(77.5);
    expect(snapDown(76, bar)).toBe(75);
    expect(snapDown(75.4, bar)).toBe(75);
    expect(snapDown(5, bar)).toBe(20);
    expect(snapDown(23, kb)).toBe(16);
    expect(snapDown(23.8, kb)).toBe(24);
    expect(snapDown(5, kb)).toBe(12); // leichteste vorhandene
  });
  it('nächstschwerere Stufe', () => {
    expect(nextHeavier(16, kb)).toBe(24);
    expect(nextHeavier(24, kb)).toBeNull();
    expect(nextHeavier(80, bar)).toBe(82.5);
  });
});

describe('1RM', () => {
  const h = [set('old', 200, 100, 5), set('a', 20, 80, 8), set('b', 5, 85, 5), set('b', 5, 120, 1, { type: 'warmup' })];
  it('bestes 1RM der letzten 90 Tage, sonst das beste überhaupt', () => {
    expect(currentOneRepMax(h, 'x', now)).toMatchObject({ value: 101.3, weight: 80, reps: 8, recent: true });
    expect(currentOneRepMax([h[0]], 'x', now)).toMatchObject({ weight: 100, recent: false });
    expect(currentOneRepMax(h, 'y', now)).toBeNull();
  });
  it('Empfehlung lässt Wiederholungen im Tank', () => {
    expect(recommendWeight(100, 1, bar, 0)).toBe(100);
    expect(recommendWeight(100, 8, bar)).toBe(77.5); // 100 / (1 + 9/30) = 76,9
    expect(recommendWeight(100, 5, bar, 0)).toBe(85); // 85,7
  });
  it('1RM-Test steigert auf vorhandene Gewichte', () => {
    expect(oneRepMaxTest(100, bar).map((s) => [s.weight, s.reps, s.attempt])).toEqual([
      [50, 5, false], [70, 3, false], [80, 2, false], [90, 1, false], [100, 1, true], [102.5, 1, true],
    ]);
    const k = oneRepMaxTest(25, kb);
    expect(k.map((s) => s.weight)).toEqual([12, 16, 24]);
    expect(k.filter((s) => s.attempt)).toHaveLength(1);
  });
});

describe('suggestSet', () => {
  const orm = { value: 100, weight: 80, reps: 8, date: now, recent: true };
  it('alle Sätze geschafft → schwerer', () => {
    expect(suggestSet({ last: [set('a', 3, 80, 8), set('a', 3, 80, 9)], oneRepMax: orm, targetReps: 8, rule: bar })).toEqual({ weight: 82.5, reps: 8, reason: 'progress' });
  });
  it('Ziel verfehlt oder RPE > 9 → halten', () => {
    expect(suggestSet({ last: [set('a', 3, 80, 8), set('a', 3, 80, 6)], oneRepMax: orm, targetReps: 8, rule: bar })).toMatchObject({ weight: 80, reason: 'hold' });
    expect(suggestSet({ last: [set('a', 3, 80, 8, { rpe: 9.5 })], oneRepMax: orm, targetReps: 8, rule: bar })).toMatchObject({ weight: 80, reason: 'hold' });
  });
  it('großer Kettlebell-Sprung → erst mehr Wdh., ab 12 schwerer', () => {
    expect(suggestSet({ last: [set('a', 3, 16, 8)], oneRepMax: null, targetReps: 8, rule: kb })).toEqual({ weight: 16, reps: 9, reason: 'reps', nextWeight: 24 });
    expect(suggestSet({ last: [set('a', 3, 16, 12)], oneRepMax: null, targetReps: 8, rule: kb })).toMatchObject({ weight: 24, reason: 'progress' });
    expect(suggestSet({ last: [set('a', 3, 24, 8)], oneRepMax: null, targetReps: 8, rule: kb })).toEqual({ weight: 24, reps: 9, reason: 'reps' });
  });
  it('ohne letzte Einheit aus dem 1RM, ohne Daten nichts', () => {
    expect(suggestSet({ last: [], oneRepMax: orm, targetReps: 5, rule: bar })).toMatchObject({ reps: 5, reason: 'e1rm' });
    expect(suggestSet({ last: [], oneRepMax: null, targetReps: 5, rule: bar })).toBeNull();
  });
  it('lastWorkSets: nur Arbeitssätze der letzten Einheit', () => {
    const h = [set('a', 9, 70, 8), set('b', 2, 40, 10, { type: 'warmup' }), set('b', 2, 80, 8)];
    expect(lastWorkSets(h, 'x').map((s) => s.weight)).toEqual([80]);
  });
});

describe('warmupPlan', () => {
  it('nur Stufen unter dem Arbeitsgewicht, keine doppelten', () => {
    expect(warmupPlan(100, bar)).toEqual([{ weight: 40, reps: 10 }, { weight: 60, reps: 6 }, { weight: 80, reps: 3 }]);
    expect(warmupPlan(24, kb)).toEqual([{ weight: 12, reps: 10 }, { weight: 16, reps: 3 }]);
    expect(warmupPlan(12, kb)).toEqual([]);
    expect(warmupPlan(20, FREE_WEIGHT).every((s) => s.weight < 20)).toBe(true);
  });
});
