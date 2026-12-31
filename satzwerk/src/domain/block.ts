/** Ablauf und Ergebnis von Blöcken (Warm-up, Finisher, Zirkel) mit mehreren Übungen. Rein und testbar. */
import { type BlockKind, type BlockResult, type BlockTimer, type DraftExercise, emptySet, newKey } from './workout';

export const BLOCK_KINDS: Record<BlockKind, string> = { warmup: 'Warm-up', main: 'Hauptteil', finisher: 'Finisher', cooldown: 'Cool-down' };

export type BlockStep = {
  /** Index der Übung im Block. */
  ex: number;
  round: number;
  /** Arbeitszeit; null = selbst weiterschalten. */
  seconds: number | null;
  rest: number;
};

export type StepState = { phase: 'work' | 'rest' | 'done'; index: number; remaining: number };

const openSets = (e: DraftExercise) => e.sets.filter((s) => !s.completed);

/** Offene Runden = meiste offene Sätze einer Übung im Block. */
export const blockRounds = (exercises: DraftExercise[]) => Math.max(0, ...exercises.map((e) => openSets(e).length));

/** Reihenfolge der Schritte; AMRAP und „auf Zeit“ haben keine, dort zählt man Runden selbst. */
export function blockSteps(timer: BlockTimer, exercises: DraftExercise[]): BlockStep[] {
  if (exercises.length === 0) return [];
  if (timer.mode === 'emom') {
    return Array.from({ length: timer.minutes }, (_, i) => ({ ex: i % exercises.length, round: Math.floor(i / exercises.length) + 1, seconds: 60, rest: 0 }));
  }
  if (timer.mode !== 'guided' && timer.mode !== 'interval') return [];
  const steps: BlockStep[] = [];
  for (let r = 0; r < blockRounds(exercises); r++) {
    exercises.forEach((e, ex) => {
      const set = openSets(e)[r];
      if (!set) return;
      if (timer.mode === 'interval') steps.push({ ex, round: r + 1, seconds: timer.work, rest: timer.rest });
      else steps.push({ ex, round: r + 1, seconds: (set.reps ?? 0) + (set.repsRight ?? 0) > 0 || set.distance ? null : set.duration, rest: 0 });
    });
  }
  return steps;
}

/** Wo steht ein Ablauf mit festen Zeiten nach `elapsed` Sekunden? */
export function stepStateAt(steps: BlockStep[], elapsed: number): StepState {
  let t = Math.max(0, elapsed);
  for (const [index, s] of steps.entries()) {
    const work = s.seconds ?? 0;
    if (t < work) return { phase: 'work', index, remaining: Math.ceil(work - t) };
    t -= work;
    // Nach dem letzten Schritt keine Pause mehr.
    const rest = index === steps.length - 1 ? 0 : s.rest;
    if (t < rest) return { phase: 'rest', index, remaining: Math.ceil(rest - t) };
    t -= rest;
  }
  return { phase: 'done', index: Math.max(0, steps.length - 1), remaining: 0 };
}

export function describeTimer(timer: BlockTimer | null, exercises: DraftExercise[]): string {
  const rounds = Math.max(0, ...exercises.map((e) => e.sets.length));
  const r = rounds === 1 ? '1 Runde' : `${rounds} Runden`;
  switch (timer?.mode) {
    case 'interval':
      return `${r} · ${timer.work} s Arbeit / ${timer.rest} s Pause`;
    case 'emom':
      return `EMOM ${timer.minutes} min – jede Minute ${exercises.length > 1 ? 'die nächste Übung' : 'ein Satz'}`;
    case 'amrap':
      return `AMRAP ${timer.minutes} min – so viele Runden wie möglich`;
    case 'fortime':
      return `${r} auf Zeit${timer.capMinutes ? ` · höchstens ${timer.capMinutes} min` : ''}`;
    default:
      return r;
  }
}

const pad = (n: number) => String(n).padStart(2, '0');
export function describeResult(r: BlockResult): string {
  const time = `${Math.floor(r.seconds / 60)}:${pad(Math.round(r.seconds) % 60)}`;
  if (r.rounds === null) return `Geschafft in ${time}`;
  return `${r.rounds} ${r.rounds === 1 ? 'Runde' : 'Runden'}${r.extraReps ? ` + ${r.extraReps} Wdh.` : ''} in ${time}`;
}

/** Schritte 0 … n−1 erledigt → je Übung so viele Sätze. */
export function setsFromSteps(steps: BlockStep[], done: number, exerciseCount: number): number[] {
  const counts = Array<number>(exerciseCount).fill(0);
  for (const s of steps.slice(0, done)) counts[s.ex] += 1;
  return counts;
}

/** Trägt erledigte Sätze je Übung ein (fehlende Sätze werden ergänzt) und merkt sich das Ergebnis. */
export function applyBlockSets(list: DraftExercise[], keys: string[], counts: number[], result: BlockResult, workSeconds: number | null = null): DraftExercise[] {
  return list.map((e) => {
    const at = keys.indexOf(e.key);
    if (at < 0) return e;
    let left = counts[at] ?? 0;
    const finish = (s: DraftExercise['sets'][number]) => ({ ...s, duration: workSeconds ?? s.duration, completed: true });
    const sets = e.sets.map((s) => (!s.completed && left > 0 ? (left--, finish(s)) : s));
    const template = e.sets[e.sets.length - 1] ?? emptySet();
    while (left-- > 0) sets.push({ ...finish(template), key: newKey(), rpe: null, note: '' });
    return { ...e, sets, block: e.block && { ...e.block, result } };
  });
}

/** AMRAP: volle Runden plus angefangene Runde. Die Extra-Wdh. verteilen sich der Reihe nach auf die Übungen. */
export function applyAmrap(list: DraftExercise[], keys: string[], result: BlockResult): DraftExercise[] {
  let extra = result.extraReps ?? 0;
  return list.map((e) => {
    if (!keys.includes(e.key)) return e;
    const template = openSets(e)[0] ?? e.sets[e.sets.length - 1] ?? emptySet();
    const done = e.sets.filter((s) => s.completed);
    const copy = (patch = {}) => ({ ...template, key: newKey(), rpe: null, note: '', completed: true, ...patch });
    const sets = [...done, ...Array.from({ length: result.rounds ?? 0 }, () => copy())];
    const left = Math.min(extra, template.reps ?? 0);
    const right = Math.min(extra - left, template.repsRight ?? 0);
    if (left > 0) sets.push(copy({ reps: left, repsRight: template.repsRight === null ? null : right }));
    extra -= left + right;
    return { ...e, sets: sets.length ? sets : e.sets, block: e.block && { ...e.block, result } };
  });
}
