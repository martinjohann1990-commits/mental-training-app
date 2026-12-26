import { liveRecords } from '../live-records';
import { prefillFromLast, type LastSet } from '../routine';
import type { HistorySet } from '../stats';
import { isAvailable, nextHeavier, suggestSet, type WeightRule } from '../strength';
import { type DraftExercise, emptySet } from '../workout';

const vals = { weight: null, reps: null, repsRight: null, duration: null, distance: null };
const hist = (exerciseId: string, v: Partial<HistorySet>): HistorySet =>
  ({ workoutId: 'w', startedAt: 1, endedAt: 2, exerciseId, type: 'normal', rpe: null, ...vals, ...v }) as HistorySet;
const ex = (exerciseId: string, sets: Partial<DraftExercise['sets'][number]>[], extra: Partial<DraftExercise> = {}): DraftExercise => ({
  key: exerciseId + Math.random(), exerciseId, supersetGroup: null, restSeconds: 90, note: '', interval: null,
  sets: sets.map((s, i) => ({ ...emptySet(), key: `${exerciseId}${i}`, ...s })), ...extra,
});
const last = (...sets: Partial<LastSet>[]): LastSet[] => sets.map((s) => ({ type: 'normal', ...vals, ...s }));

describe('liveRecords', () => {
  const h = [hist('a', { weight: 20, reps: 10 }), hist('p', { reps: 12 }), hist('pl', { duration: 60 })];
  it('meldet Gewichts- und 1RM-Rekorde, aber jeden Bestwert nur einmal', () => {
    const r = liveRecords(h, [ex('a', [{ weight: 22, reps: 8, completed: true }, { weight: 22, reps: 8, completed: true }, { weight: 22, reps: 10, completed: true }])]);
    expect(r.get('a0')).toEqual({ kind: 'weight', value: 22 });
    expect(r.has('a1')).toBe(false);
    expect(r.get('a2')?.kind).toBe('e1rm');
  });
  it('ignoriert offene Sätze, Aufwärmsätze, neue Übungen und Intervalle', () => {
    expect(liveRecords(h, [ex('a', [{ weight: 30, reps: 5 }])]).size).toBe(0);
    expect(liveRecords(h, [ex('a', [{ weight: 30, reps: 5, completed: true, type: 'warmup' }])]).size).toBe(0);
    expect(liveRecords(h, [ex('neu', [{ weight: 30, reps: 5, completed: true }])]).size).toBe(0);
    expect(liveRecords(h, [ex('a', [{ weight: 30, reps: 5, completed: true }], { interval: { mode: 'amrap', minutes: 5 } })]).size).toBe(0);
  });
  it('viele leichte Wdh. mit Gewicht sind kein Rekord; ohne Gewicht zählen Wdh. und Zeit', () => {
    expect(liveRecords(h, [ex('a', [{ weight: 5, reps: 40, completed: true }])]).size).toBe(0);
    expect(liveRecords(h, [ex('p', [{ reps: 13, completed: true }])]).get('p0')).toEqual({ kind: 'reps', value: 13 });
    expect(liveRecords(h, [ex('pl', [{ duration: 75, completed: true }])]).get('pl0')).toEqual({ kind: 'duration', value: 75 });
  });
});

describe('prefillFromLast', () => {
  it('übernimmt Gewichte, behält Ziel-Wdh., füllt zusätzliche Sätze', () => {
    const [e] = prefillFromLast([ex('a', [{ weight: 20, reps: 10 }, { weight: 20, reps: 10 }, { weight: 20, reps: 10 }])], { a: [last({ weight: 21, reps: 9 }, { weight: 22, reps: 8 })] });
    expect(e.sets.map((s) => [s.weight, s.reps])).toEqual([[21, 10], [22, 10], [22, 10]]);
  });
  it('lässt bei Pyramiden zusätzliche Sätze unverändert und trennt Aufwärmsätze', () => {
    const [e] = prefillFromLast([ex('a', [{ weight: 10, reps: 10, type: 'warmup' }, { weight: 20, reps: 10 }, { weight: 24, reps: 6 }])], { a: [last({ weight: 21, reps: 9 })] });
    expect(e.sets.map((s) => s.weight)).toEqual([10, 21, 24]);
  });
  it('ohne Gewicht zählt der bessere Wert; leere Vorgaben bleiben leer', () => {
    const l = { p: [last({ reps: 14 }, { reps: 8 }, { reps: 9 })] };
    const [e] = prefillFromLast([ex('p', [{ reps: 10 }, { reps: 10 }, {}])], l);
    expect(e.sets.map((s) => s.reps)).toEqual([14, 10, null]);
  });
  it('ordnet doppelte Übungen der Reihe nach zu', () => {
    const r = prefillFromLast([ex('a', [{ weight: 1 }]), ex('a', [{ weight: 1 }]), ex('a', [{ weight: 1 }])], { a: [last({ weight: 30 }), last({ weight: 10 })] });
    expect(r.map((e) => e.sets[0].weight)).toEqual([30, 10, 1]);
  });
});

describe('Vorschläge nur mit vorhandenen Gewichten', () => {
  const rule: WeightRule = { options: [16, 20, 24], step: 2.5, min: 0 };
  const orm = (value: number) => ({ value, weight: 1, reps: 1, date: 0, recent: true });
  const s = (weight: number, reps: number, targetReps: number, r = rule, oneRepMax: ReturnType<typeof orm> | null = null) =>
    suggestSet({ last: [{ weight, reps, rpe: null }], oneRepMax, targetReps, rule: r });
  it('weicht auf ein vorhandenes Gewicht mit gleichwertigen Wdh. aus', () => {
    expect(s(21, 8, 10)).toEqual({ weight: 20, reps: 9, reason: 'swap', lastWeight: 21 });
    // 16 kg × 24 wäre gleichwertig, 24 kg × 5 liegt näher am Ziel.
    expect(s(21.5, 9, 10, { options: [16, 24], step: 2.5, min: 0 })).toMatchObject({ weight: 24, reps: 4, reason: 'swap' });
    expect(s(40, 8, 8)).toMatchObject({ weight: 24, reason: 'swap' });
    expect(s(8, 10, 10)).toMatchObject({ weight: 16, reps: 1, reason: 'swap' });
    expect(s(21, 10, 10)).toMatchObject({ weight: 24, reps: 10, reason: 'progress' });
  });
  it('liefert für viele Fälle immer ein vorhandenes Gewicht', () => {
    for (let w = 4; w <= 60; w += 0.5) for (const reps of [3, 8, 12, 15]) for (const o of [null, orm(w * 1.3)]) {
      const r = s(w, reps, 10, rule, o)!;
      expect(isAvailable(r.weight, rule)).toBe(true);
      expect(r.reps).toBeGreaterThan(0);
    }
  });
  it('rechnet bei deutlich höherem Wdh.-Ziel leichter', () => {
    const free: WeightRule = { options: null, step: 2.5, min: 20 };
    expect(s(100, 5, 10, free, orm(116.7))).toMatchObject({ weight: 85, reps: 10, reason: 'e1rm' });
    expect(s(100, 9, 10, free, orm(130))).toMatchObject({ weight: 100, reason: 'hold' });
    expect(nextHeavier(61, free)).toBe(62.5);
    expect(nextHeavier(60, free)).toBe(62.5);
  });
});
