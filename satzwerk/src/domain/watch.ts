/**
 * Austauschformat und Regeln für die Uhr-App (wear/). Rein und testbar; Gewichte in kg.
 *
 * Handy → Uhr: `WatchState` (laufendes Workout, Einstellungen, Quittungen) und je Routine eine startfertige Vorlage.
 * Uhr → Handy: `WatchOp`. Jede Änderung trägt absolute Werte, doppeltes Anwenden ändert also nichts.
 * Das Gegenstück in Kotlin steht in wear/android/app/src/main/java/app/satzwerk/wear/model.
 */
import type { LoggingType } from './catalog';
import { alignPrevious } from './draft-ops';
import { describeInterval } from './interval';
import type { WeightRule } from './strength';
import { KG_PER_LB, type Unit } from './units';
import { type DraftExercise, type DraftSet, emptySet, type IntervalConfig, type SetType, type SetValues, type WorkoutDraft } from './workout';

export const WATCH_VERSION = 1;

export type WatchSet = SetValues & {
  key: string;
  type: SetType;
  done: boolean;
  /** Werte vom letzten Mal – füllen leere Felder. */
  prev: SetValues | null;
};

export type WatchExercise = {
  key: string;
  exerciseId: string;
  name: string;
  logging: LoggingType;
  group: number | null;
  rest: number;
  note: string;
  interval: IntervalConfig | null;
  intervalText: string | null;
  weights: WeightRule;
  sets: WatchSet[];
};

export type WatchRest = { endsAt: number; total: number };

export type WatchWorkout = {
  /** Startzeit in ms; bei Vorlagen 0. */
  id: number;
  routineId: string | null;
  name: string;
  exercises: WatchExercise[];
  rest: WatchRest | null;
};

export type WatchState = {
  v: number;
  unit: Unit;
  /** Je Uhr-Installation die höchste verarbeitete Änderung. */
  acks: Record<string, number>;
  workout: WatchWorkout | null;
};

export type WatchRoutine = { id: string; name: string; exercises: number; sets: number };

type OpBase = { src: string; seq: number; at: number; wid: number };
export type SetPatch = { ex: string; key: string; values: SetValues; done: boolean };
export type WatchOp = OpBase &
  (
    | { t: 'start'; workout: WatchWorkout }
    /** `rest.endsAt` 0 = Pause beendet; ohne `rest` bleibt sie, wie sie ist. */
    | { t: 'patch'; sets: SetPatch[]; rest?: WatchRest | null }
    | { t: 'add'; ex: string; set: WatchSet }
    | { t: 'finish' }
    | { t: 'discard' }
  );

export type ExerciseInfo = { name: string; loggingType: LoggingType; rule: WeightRule };

const values = (s: SetValues): SetValues => ({ weight: s.weight, reps: s.reps, repsRight: s.repsRight, duration: s.duration, distance: s.distance });

/** In lbs sind 5er-Schritte üblich; feste Stufen bleiben, wie sie sind. */
function ruleForUnit(rule: WeightRule, unit: Unit): WeightRule {
  return unit === 'lbs' && !rule.options?.length ? { ...rule, step: 5 * KG_PER_LB } : rule;
}

export function toWatchExercises(
  exercises: DraftExercise[],
  info: (exerciseId: string) => ExerciseInfo,
  previous: Record<string, (SetValues & { type: SetType })[]>,
  unit: Unit,
): WatchExercise[] {
  return exercises.map((e) => {
    const { name, loggingType, rule } = info(e.exerciseId);
    const prev = alignPrevious(e.sets, previous[e.exerciseId]);
    return {
      key: e.key,
      exerciseId: e.exerciseId,
      name,
      // Ältere Uhr-Versionen kennen „cardio“ nicht: Distanz und Zeit gibt es auch hier.
      logging: loggingType === 'cardio' ? 'weight_duration_distance' : loggingType,
      group: e.supersetGroup,
      rest: e.restSeconds,
      note: e.note,
      interval: e.interval,
      intervalText: e.interval ? describeInterval(e.interval) : null,
      weights: ruleForUnit(rule, unit),
      sets: e.sets.map((s, i) => ({ key: s.key, type: s.type, ...values(s), done: s.completed, prev: prev[i] ? values(prev[i]) : null })),
    };
  });
}

function fromWatchSet(s: WatchSet): DraftSet {
  return { ...emptySet(s.type), key: s.key, ...values(s), completed: s.done };
}

export function fromWatchWorkout(w: WatchWorkout): WorkoutDraft {
  return {
    name: w.name,
    routineId: w.routineId,
    startedAt: w.id,
    rest: null,
    exercises: w.exercises.map((e) => ({
      key: e.key,
      exerciseId: e.exerciseId,
      supersetGroup: e.group,
      restSeconds: e.rest,
      note: e.note,
      interval: e.interval,
      sets: e.sets.map(fromWatchSet),
    })),
  };
}

/** Wendet Satz-Änderungen der Uhr an. Unbekannte Übungen und Sätze (am Handy gelöscht) werden übergangen. */
export function applyWatchSets(exercises: DraftExercise[], op: Extract<WatchOp, { t: 'patch' | 'add' }>): DraftExercise[] {
  if (op.t === 'add') {
    return exercises.map((e) => (e.key !== op.ex || e.sets.some((s) => s.key === op.set.key) ? e : { ...e, sets: [...e.sets, fromWatchSet(op.set)] }));
  }
  const patches = new Map(op.sets.map((p) => [`${p.ex}/${p.key}`, p]));
  return exercises.map((e) => {
    if (!e.sets.some((s) => patches.has(`${e.key}/${s.key}`))) return e;
    return {
      ...e,
      sets: e.sets.map((s) => {
        const p = patches.get(`${e.key}/${s.key}`);
        return p ? { ...s, ...values(p.values), completed: p.done } : s;
      }),
    };
  });
}

/** Fehlt eine Änderung dazwischen, höchstens so lange auf sie warten. */
const GAP_WAIT_MS = 15_000;

/**
 * Welche Änderungen sind jetzt dran? Je Uhr lückenlos nach Nummer; `retry`, wenn noch auf eine fehlende gewartet wird.
 */
export function pendingOps(ops: WatchOp[], acks: Record<string, number>, now: number): { ops: WatchOp[]; retry: boolean } {
  const bySrc = new Map<string, WatchOp[]>();
  for (const op of ops) if (op.seq > (acks[op.src] ?? 0)) bySrc.set(op.src, [...(bySrc.get(op.src) ?? []), op]);
  const ready: WatchOp[] = [];
  let retry = false;
  for (const [src, list] of bySrc) {
    list.sort((a, b) => a.seq - b.seq);
    let last = acks[src] ?? 0;
    for (const op of list) {
      if (op.seq !== last + 1 && now - op.at < GAP_WAIT_MS) {
        retry = true;
        break;
      }
      ready.push(op);
      last = op.seq;
    }
  }
  return { ops: ready.sort((a, b) => (a.src === b.src ? a.seq - b.seq : a.at - b.at)), retry };
}

/** Quittungen fortschreiben; nur die drei zuletzt benutzten Uhr-Installationen behalten. */
export function advanceAck(acks: Record<string, number>, op: Pick<WatchOp, 'src' | 'seq'>): Record<string, number> {
  const others = Object.entries(acks).filter(([src]) => src !== op.src);
  return Object.fromEntries([...others.slice(-2), [op.src, Math.max(acks[op.src] ?? 0, op.seq)]]);
}

/** Übung, mit der es nach diesem Satz weitergeht (Supersatz: reihum; sonst nächste Übung, wenn alles abgehakt ist). */
export function nextExerciseAfter(exercises: DraftExercise[], exKey: string, setKey: string): DraftExercise | undefined {
  const i = exercises.findIndex((e) => e.key === exKey);
  const ex = exercises[i];
  if (!ex) return undefined;
  if (ex.supersetGroup !== null) {
    const group = exercises.filter((e) => e.supersetGroup === ex.supersetGroup);
    return group[group.indexOf(ex) + 1] ?? group[0] ?? ex;
  }
  return ex.sets.every((s) => s.completed || s.key === setKey) ? (exercises[i + 1] ?? ex) : ex;
}

/** Nachricht der Uhr prüfen: Unlesbares ignorieren statt abstürzen. */
export function parseWatchOp(json: string): WatchOp | null {
  try {
    const o = JSON.parse(json) as Partial<WatchOp> & Record<string, unknown>;
    if (typeof o.src !== 'string' || typeof o.seq !== 'number' || typeof o.at !== 'number' || typeof o.wid !== 'number') return null;
    const ok =
      o.t === 'finish' ||
      o.t === 'discard' ||
      (o.t === 'patch' && Array.isArray(o.sets)) ||
      (o.t === 'add' && typeof o.ex === 'string' && !!o.set) ||
      (o.t === 'start' && Array.isArray((o.workout as WatchWorkout | undefined)?.exercises));
    return ok ? (o as WatchOp) : null;
  } catch {
    return null;
  }
}
