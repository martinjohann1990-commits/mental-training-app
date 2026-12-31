import { requireOptionalNativeModule } from 'expo';
import { addDatabaseChangeListener } from 'expo-sqlite';
import { router } from 'expo-router';

import { customEquipmentQuery } from '@/db/repo/custom-equipment';
import { allProfilesQuery } from '@/db/repo/equipment';
import { allExercisesWithArchivedQuery } from '@/db/repo/exercises';
import { allRoutinesQuery, getRoutine, updateRoutineExercises } from '@/db/repo/routines';
import { readSetting, writeSetting } from '@/db/repo/settings';
import { lastRoutineSets, previousSetsFor, saveWorkout, workoutExistsAt } from '@/db/repo/workouts';
import { parseEquipmentConfig } from '@/domain/equipment';
import { prefillFromLast, routineToDraftExercises } from '@/domain/routine';
import { compareWithRoutine, mergeValues } from '@/domain/routine-diff';
import {
  advanceAck,
  applyWatchSets,
  type ExerciseInfo,
  fromWatchWorkout,
  nextExerciseAfter,
  parseWatchOp,
  pendingOps,
  toWatchExercises,
  WATCH_VERSION,
  type WatchOp,
  type WatchRoutine,
  type WatchState,
  type WatchWorkout,
} from '@/domain/watch';
import { weightRuleFor } from '@/domain/weight-rule';
import { workoutSummary, type WorkoutDraft } from '@/domain/workout';
import { useActiveWorkout } from '@/stores/active-workout';
import { useSettings } from '@/stores/settings';
import { showSnack } from '@/stores/snackbar';

export type WatchStatus = { available: boolean; watches: { name: string; installed: boolean }[] };

type WatchModule = {
  statusAsync: () => Promise<WatchStatus>;
  putAsync: (path: string, json: string, urgent: boolean) => Promise<void>;
  removeAsync: (path: string) => Promise<void>;
  pathsAsync: (prefix: string) => Promise<string[]>;
  opsAsync: () => Promise<string[]>;
  settled: () => void;
  addListener: (event: 'onOps', cb: () => void) => { remove: () => void };
};

const STATE = '/satzwerk/state';
const ROUTINES = '/satzwerk/routines';
const ROUTINE = '/satzwerk/routine/';
const ACKS_KEY = 'watchAcks';
/** Ein DataItem fasst 100 KB. */
const MAX_BYTES = 95_000;
/** Änderungen an diesen Tabellen betreffen die Vorlagen auf der Uhr. */
const TABLES = new Set(['routines', 'workouts', 'exercises', 'equipment_profiles', 'custom_equipment']);

const native = () => requireOptionalNativeModule<WatchModule>('SatzwerkWatch');

export const watchSupported = () => native() !== null;

export async function watchStatus(): Promise<WatchStatus> {
  return (await native()?.statusAsync()) ?? { available: false, watches: [] };
}

let acks: Record<string, number> = {};
let infoCache: Promise<(id: string) => ExerciseInfo> | null = null;
let previousCache: { key: string; value: Awaited<ReturnType<typeof previousSetsFor>> } | null = null;
const sent = new Map<string, string>();

/** Alles nacheinander: Quittung und Workout-Stand müssen zusammenpassen. */
let queue: Promise<unknown> = Promise.resolve();
function enqueue(job: () => Promise<void>): Promise<void> {
  const next = queue.then(job);
  queue = next.catch((e: unknown) => console.warn('Uhr-Abgleich:', e instanceof Error ? e.message : e));
  return next;
}

async function loadInfo(): Promise<(id: string) => ExerciseInfo> {
  const [exercises, profiles, custom] = await Promise.all([allExercisesWithArchivedQuery(), allProfilesQuery(), customEquipmentQuery()]);
  const activeId = useSettings.getState().activeProfileId;
  const profile = profiles.find((p) => p.id === activeId) ?? profiles[0];
  const config = profile ? parseEquipmentConfig(profile.config) : null;
  const weights = new Map(custom.map((c) => [`custom:${c.id}`, c.weights]));
  const byId = new Map(exercises.map((e) => [e.id, e]));
  return (id) => {
    const e = byId.get(id);
    return { name: e?.name ?? 'Übung', loggingType: e?.loggingType ?? 'weight_reps', rule: weightRuleFor(e?.equipment ?? [], config, weights) };
  };
}
const exerciseInfo = () => (infoCache ??= loadInfo());

async function put(path: string, value: unknown, urgent: boolean): Promise<void> {
  const json = JSON.stringify(value);
  if (sent.get(path) === json) return;
  if (new TextEncoder().encode(json).length > MAX_BYTES) throw new Error(`${path} ist zu groß für die Uhr`);
  await native()?.putAsync(path, json, urgent);
  sent.set(path, json);
}

async function watchWorkout(draft: WorkoutDraft): Promise<WatchWorkout> {
  const key = [...new Set(draft.exercises.map((e) => e.exerciseId))].sort().join(',');
  if (previousCache?.key !== key) previousCache = { key, value: await previousSetsFor(key ? key.split(',') : []) };
  const { rest } = draft;
  return {
    id: draft.startedAt,
    routineId: draft.routineId,
    name: draft.name,
    exercises: toWatchExercises(draft.exercises, await exerciseInfo(), previousCache.value, useSettings.getState().unit),
    rest: rest && { endsAt: rest.endsAt, total: rest.total },
  };
}

async function publishState(): Promise<void> {
  const { draft } = useActiveWorkout.getState();
  const state: WatchState = { v: WATCH_VERSION, unit: useSettings.getState().unit, acks, workout: draft && (await watchWorkout(draft)) };
  await put(STATE, state, true);
}

/** Übersicht und startfertige Vorlagen: Die Uhr kann damit auch ohne Handy loslegen. */
async function publishRoutines(): Promise<void> {
  const module = native();
  if (!module) return;
  const { prefillLast, unit } = useSettings.getState();
  const info = await exerciseInfo();
  const routines = await allRoutinesQuery();
  const list: WatchRoutine[] = [];
  for (const r of routines) {
    if (r.exercises.length === 0) continue;
    const last = prefillLast ? await lastRoutineSets(r.id, r.updatedAt.getTime()) : {};
    // Feste Schlüssel statt zufälliger, damit unveränderte Vorlagen nicht erneut übertragen werden.
    const exercises = prefillFromLast(routineToDraftExercises(r.exercises), last).map((e, i) => ({
      ...e,
      key: `${i}`,
      sets: e.sets.map((s, j) => ({ ...s, key: `${i}-${j}` })),
    }));
    const previous = await previousSetsFor(exercises.map((e) => e.exerciseId));
    const template: WatchWorkout = { id: 0, routineId: r.id, name: r.name, exercises: toWatchExercises(exercises, info, previous, unit), rest: null };
    await put(ROUTINE + r.id, template, false);
    list.push({ id: r.id, name: r.name, exercises: exercises.length, sets: exercises.reduce((n, e) => n + e.sets.length, 0) });
  }
  await put(ROUTINES, { v: WATCH_VERSION, routines: list }, false);
  const keep = new Set(list.map((r) => ROUTINE + r.id));
  for (const path of await module.pathsAsync(ROUTINE)) {
    if (keep.has(path)) continue;
    await module.removeAsync(path);
    sent.delete(path);
  }
}

const isEmpty = (d: WorkoutDraft) => workoutSummary(d).sets === 0;

/** Speichert wie der Abschluss-Bildschirm, aber ohne Rückfragen; Gefühl und Notiz lassen sich am Handy nachtragen. */
async function finishFromWatch(draft: WorkoutDraft, endedAt: number): Promise<void> {
  if (!isEmpty(draft) && !(await workoutExistsAt(draft.startedAt))) {
    const id = await saveWorkout(draft, { name: draft.name, notes: '', rating: null, energy: null }, Math.max(endedAt, draft.startedAt + 1000));
    const routine = draft.routineId ? await getRoutine(draft.routineId) : null;
    if (routine && useSettings.getState().updateRoutineValues) {
      const diff = compareWithRoutine(routine.exercises, draft.exercises);
      if (!diff.structural && diff.values.length) await updateRoutineExercises(routine.id, mergeValues(routine.exercises, draft.exercises));
    }
    showSnack('Workout von der Uhr gespeichert', { label: 'Ansehen', onPress: () => router.push({ pathname: '/workout/[id]', params: { id } }) });
  }
  useActiveWorkout.getState().discard();
}

async function apply(op: WatchOp): Promise<void> {
  const store = useActiveWorkout.getState();
  const { draft } = store;
  if (op.t === 'start') {
    if (draft?.startedAt === op.wid || (await workoutExistsAt(op.wid))) return;
    // Am Handy lief schon etwas (die Uhr war getrennt): abgehakte Sätze nicht verlieren.
    if (draft && !isEmpty(draft)) await finishFromWatch(draft, op.at);
    const started = fromWatchWorkout(op.workout);
    // Die Uhr kennt keine Blöcke: Warm-up & Finisher aus der Routine wieder zuordnen (die Schlüssel sind Positionen).
    const routine = started.routineId ? await getRoutine(started.routineId) : null;
    store.replaceDraft({
      ...started,
      exercises: started.exercises.map((e) => {
        const from = routine?.exercises[Number(e.key)];
        return from?.block && from.exerciseId === e.exerciseId ? { ...e, block: from.block } : e;
      }),
    });
    return;
  }
  if (draft?.startedAt !== op.wid) return;
  if (op.t === 'finish') return finishFromWatch(draft, op.at);
  if (op.t === 'discard') return store.discard();
  store.setExercises((list) => applyWatchSets(list, op));
  if (op.t === 'patch' && op.rest) {
    const done = op.sets.findLast((s) => s.done);
    const next = done && nextExerciseAfter(useActiveWorkout.getState().draft?.exercises ?? [], done.ex, done.key);
    store.setRest(op.rest.endsAt ? op.rest : null, next && (await exerciseInfo())(next.exerciseId).name);
  }
}

async function processOps(): Promise<void> {
  const module = native();
  if (!module) return;
  try {
    const all = (await module.opsAsync()).map(parseWatchOp).filter((o): o is WatchOp => o !== null);
    const { ops, retry } = pendingOps(all, acks, Date.now());
    if (retry) setTimeout(() => void enqueue(processOps), 5000);
    if (ops.length === 0) return;
    let next = acks;
    try {
      for (const op of ops) {
        await apply(op);
        next = advanceAck(next, op);
      }
    } finally {
      // Erst das Workout sichern, dann quittieren: Danach löscht die Uhr ihre Kopie.
      await useActiveWorkout.getState().flush();
      if (next !== acks) await writeSetting(ACKS_KEY, next);
      acks = next;
      await publishState();
    }
  } finally {
    module.settled();
  }
}

function debounced(ms: number, job: () => Promise<void>): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(() => void enqueue(job).catch(() => {}), ms);
  };
}

let started = false;

/** Startet den Abgleich mit der Uhr. Ohne Modul (Web) oder ohne Wear OS passiert nichts. */
export async function startWatchSync(): Promise<void> {
  const module = native();
  if (!module || started) return;
  started = true;
  if (!(await module.statusAsync()).available) return;
  const saved = await readSetting(ACKS_KEY);
  if (saved && typeof saved === 'object') acks = saved as Record<string, number>;

  const stateLater = debounced(150, publishState);
  const routinesLater = debounced(1500, publishRoutines);
  const invalidate = () => {
    infoCache = null;
    previousCache = null;
  };
  module.addListener('onOps', () => void enqueue(processOps).catch(() => {}));
  useActiveWorkout.subscribe((s, before) => {
    if (s.draft !== before.draft) stateLater();
  });
  useSettings.subscribe((s, before) => {
    if (s.unit === before.unit && s.activeProfileId === before.activeProfileId && s.prefillLast === before.prefillLast) return;
    invalidate();
    stateLater();
    routinesLater();
  });
  addDatabaseChangeListener(({ tableName }) => {
    if (!TABLES.has(tableName)) return;
    invalidate();
    routinesLater();
  });
  await syncWatchNow();
}

/** Alles neu übertragen, z. B. nach der Installation der Uhr-App. */
export async function syncWatchNow(): Promise<void> {
  sent.clear();
  // Hakt es beim Übernehmen, soll die Uhr trotzdem den aktuellen Stand bekommen.
  await enqueue(processOps).catch(() => {});
  await enqueue(publishState);
  await enqueue(publishRoutines);
}
