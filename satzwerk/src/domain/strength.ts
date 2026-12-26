/**
 * 1RM-Empfehlungen, Progression und Aufwärmsätze. Rein und testbar. Alle Gewichte in kg.
 */
import { estimate1RM, type HistorySet } from './stats';

/** Welche Gewichte sind für eine Übung überhaupt einstellbar? */
export type WeightRule = {
  /** Feste Stufen (Kettlebells, Kurzhanteln, eigene Geräte) oder null = frei in `step`-Schritten. */
  options: number[] | null;
  step: number;
  /** Kleinstes sinnvolles Gewicht (z. B. leere Stange). */
  min: number;
};

export const FREE_WEIGHT: WeightRule = { options: null, step: 2.5, min: 0 };

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Größtes einstellbares Gewicht, das `kg` höchstens minimal (1 %) überschreitet – im Zweifel leichter. */
export function snapDown(kg: number, rule: WeightRule): number {
  const limit = kg * 1.01 + 1e-9;
  if (rule.options?.length) {
    const fitting = rule.options.filter((w) => w <= limit);
    return fitting.length ? Math.max(...fitting) : Math.min(...rule.options);
  }
  return round2(Math.max(rule.min, Math.floor(limit / rule.step) * rule.step));
}

/** Nächstschwereres einstellbares Gewicht oder null, wenn es keins gibt. */
export function nextHeavier(kg: number, rule: WeightRule): number | null {
  if (rule.options?.length) {
    const heavier = rule.options.filter((w) => w > kg + 1e-9);
    return heavier.length ? Math.min(...heavier) : null;
  }
  return round2(kg + rule.step);
}

/** Anteil des 1RM für `reps` Wiederholungen (Umkehrung der Epley-Formel). */
export function percentOf1RM(reps: number): number {
  return reps <= 1 ? 1 : 1 / (1 + reps / 30);
}

/** Empfohlenes Gewicht für `reps` Wdh., sodass `rir` Wdh. im Tank bleiben. */
export function recommendWeight(e1rm: number, reps: number, rule: WeightRule, rir = 1): number {
  return snapDown(e1rm * percentOf1RM(reps + rir), rule);
}

export type OneRepMax = { value: number; weight: number; reps: number; date: number; recent: boolean };

const DAY = 86_400_000;

/** Bestes geschätztes 1RM der letzten 90 Tage; ohne aktuelle Daten das beste überhaupt (`recent: false`). */
export function currentOneRepMax(history: HistorySet[], exerciseId: string, now: number, days = 90): OneRepMax | null {
  let recent: OneRepMax | null = null;
  let ever: OneRepMax | null = null;
  for (const s of history) {
    if (s.exerciseId !== exerciseId || s.type === 'warmup') continue;
    const value = estimate1RM(s.weight, s.reps);
    if (value === null) continue;
    const isRecent = s.startedAt >= now - days * DAY;
    const entry: OneRepMax = { value, weight: s.weight!, reps: s.reps!, date: s.startedAt, recent: isRecent };
    if (!ever || value > ever.value) ever = entry;
    if (isRecent && (!recent || value > recent.value)) recent = entry;
  }
  return recent ?? ever;
}

/** Arbeitssätze der letzten Einheit einer Übung. */
export function lastWorkSets(history: HistorySet[], exerciseId: string): HistorySet[] {
  let latest = -Infinity;
  let id: string | null = null;
  for (const s of history) {
    if (s.exerciseId === exerciseId && s.type !== 'warmup' && s.startedAt > latest) {
      latest = s.startedAt;
      id = s.workoutId;
    }
  }
  return id ? history.filter((s) => s.workoutId === id && s.exerciseId === exerciseId && s.type !== 'warmup') : [];
}

export type Suggestion = {
  weight: number;
  reps: number;
  /** progress = mehr Gewicht, reps = mehr Wdh. (Gewichtssprung zu groß), hold = Gewicht halten, e1rm = aus 1RM berechnet */
  reason: 'progress' | 'reps' | 'hold' | 'e1rm';
  /** Nächste Stufe, auf die bei reason 'reps' hingearbeitet wird. */
  nextWeight?: number;
};

/** Ab diesem Sprung (z. B. Kettlebell 16 → 24) erst Wiederholungen steigern. */
const BIG_JUMP = 1.2;
const REPS_BEFORE_BIG_JUMP = 12;

/**
 * Vorschlag für die nächste Einheit (doppelte Progression):
 * Ziel-Wdh. in allen Sätzen geschafft → schwerer; sonst Gewicht halten.
 * Ohne letzte Einheit wird aus dem 1RM gerechnet.
 */
export function suggestSet(opts: {
  last: Pick<HistorySet, 'weight' | 'reps' | 'rpe'>[];
  oneRepMax: OneRepMax | null;
  targetReps: number | null;
  rule: WeightRule;
}): Suggestion | null {
  const { oneRepMax, rule } = opts;
  const done = opts.last.filter((s) => (s.weight ?? 0) > 0 && (s.reps ?? 0) > 0);
  if (done.length > 0) {
    const top = Math.max(...done.map((s) => s.weight!));
    const atTop = done.filter((s) => s.weight === top);
    const minReps = Math.min(...atTop.map((s) => s.reps!));
    const target = opts.targetReps ?? minReps;
    const rpes = atTop.map((s) => s.rpe).filter((r): r is number => typeof r === 'number');
    const tooHard = rpes.length > 0 && Math.max(...rpes) > 9;
    if (minReps < target || tooHard) return { weight: top, reps: target, reason: 'hold' };
    const next = nextHeavier(top, rule);
    if (next === null) return { weight: top, reps: minReps + 1, reason: 'reps' };
    if (next / top > BIG_JUMP && minReps < REPS_BEFORE_BIG_JUMP) return { weight: top, reps: minReps + 1, reason: 'reps', nextWeight: next };
    return { weight: next, reps: target, reason: 'progress' };
  }
  if (!oneRepMax) return null;
  const reps = opts.targetReps ?? 8;
  return { weight: recommendWeight(oneRepMax.value, reps, rule), reps, reason: 'e1rm' };
}

export type PlannedSet = { weight: number; reps: number };

/** Entfernt Stufen, die nach dem Einrasten nicht schwerer als die vorige sind. */
function ascending(sets: PlannedSet[]): PlannedSet[] {
  return sets.filter((s, i) => i === 0 || s.weight > Math.max(...sets.slice(0, i).map((x) => x.weight)));
}

/** Aufwärmsätze bis zum Arbeitsgewicht: 40 % × 10, 60 % × 6, 80 % × 3 – nur Stufen unter dem Arbeitsgewicht. */
export function warmupPlan(workWeight: number, rule: WeightRule): PlannedSet[] {
  const plan = [
    [0.4, 10],
    [0.6, 6],
    [0.8, 3],
  ].map(([p, reps]) => ({ weight: snapDown(workWeight * p, rule), reps }));
  return ascending(plan).filter((s) => s.weight > 0 && s.weight < workWeight);
}

/** Ablauf für einen 1RM-Test: Steigerung mit wenigen Wdh., dann Versuche um das geschätzte Maximum. */
export function oneRepMaxTest(e1rm: number, rule: WeightRule): (PlannedSet & { attempt: boolean })[] {
  const warmups = ascending(
    [
      [0.5, 5],
      [0.7, 3],
      [0.8, 2],
      [0.9, 1],
    ].map(([p, reps]) => ({ weight: snapDown(e1rm * p, rule), reps })),
  );
  const first = snapDown(e1rm, rule);
  const second = nextHeavier(first, rule);
  return [
    ...warmups.filter((s) => s.weight < first).map((s) => ({ ...s, attempt: false })),
    { weight: first, reps: 1, attempt: true },
    ...(second !== null ? [{ weight: second, reps: 1, attempt: true }] : []),
  ];
}
