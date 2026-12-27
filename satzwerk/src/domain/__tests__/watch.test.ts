import opsFixture from '../../../wear/fixtures/ops.json';
import stateFixture from '../../../wear/fixtures/state.json';

import { prefillFromLast, routineToDraftExercises } from '../routine';
import { FREE_WEIGHT } from '../strength';
import {
  advanceAck,
  applyWatchSets,
  type ExerciseInfo,
  fromWatchWorkout,
  nextExerciseAfter,
  parseWatchOp,
  pendingOps,
  toWatchExercises,
  type WatchOp,
  type WatchState,
  type WatchWorkout,
} from '../watch';
import { emptySet, type DraftExercise } from '../workout';

const info = (id: string): ExerciseInfo =>
  ({
    bench: { name: 'Bankdrücken', loggingType: 'weight_reps' as const, rule: { options: null, step: 2.5, min: 20 } },
    row: { name: 'Kettlebell-Rudern', loggingType: 'reps_per_side' as const, rule: { ...FREE_WEIGHT, options: [12, 16, 24] } },
    pull: { name: 'Klimmzug', loggingType: 'bodyweight_reps' as const, rule: FREE_WEIGHT },
    plank: { name: 'Unterarmstütz', loggingType: 'duration' as const, rule: FREE_WEIGHT },
  })[id] ?? { name: 'Übung', loggingType: 'weight_reps', rule: FREE_WEIGHT };

const set = (key: string, patch: Partial<DraftExercise['sets'][number]> = {}) => ({ ...emptySet(), key, ...patch });
const exercise = (key: string, exerciseId: string, sets: DraftExercise['sets'], patch: Partial<DraftExercise> = {}): DraftExercise => ({
  key, exerciseId, supersetGroup: null, restSeconds: 90, note: '', interval: null, sets, ...patch,
});

const draft: DraftExercise[] = [
  exercise('0', 'bench', [set('0-0', { type: 'warmup', weight: 40, reps: 8 }), set('0-1', { weight: 62.5, reps: 8 }), set('0-2', { weight: 62.5, reps: 8 })], { restSeconds: 120, note: 'Schulterblätter zusammen' }),
  exercise('1', 'row', [set('1-0', { reps: 10, repsRight: 10 }), set('1-1', { reps: 10, repsRight: 10 })], { supersetGroup: 1, restSeconds: 0 }),
  exercise('2', 'pull', [set('2-0', { reps: 6 }), set('2-1', { reps: 6 })], { supersetGroup: 1, restSeconds: 90 }),
  exercise('3', 'plank', [set('3-0')], { restSeconds: 60, interval: { mode: 'tabata', workSeconds: 20, restSeconds: 10, rounds: 8 } }),
];
const previous = {
  row: [{ type: 'normal' as const, weight: 16, reps: 9, repsRight: 9, duration: null, distance: null }],
  plank: [{ type: 'normal' as const, weight: null, reps: null, repsRight: null, duration: 60, distance: null }],
};
const workout: WatchWorkout = { id: 1767200000000, routineId: 'rt_1', name: 'Oberkörper', exercises: toWatchExercises(draft, info, previous, 'kg'), rest: null };
const state: WatchState = { v: 1, unit: 'kg', acks: { a1b2c3d4: 3 }, workout };

describe('Austauschformat', () => {
  // Dieselbe Datei liest der Kotlin-Test der Uhr-App. Nach gewollten Änderungen: UPDATE_FIXTURES=1 npx jest watch
  test('state.json entspricht dem, was das Handy sendet', () => {
    if (process.env.UPDATE_FIXTURES) {
      const fs = jest.requireActual<{ writeFileSync: (path: string, text: string) => void }>('fs');
      fs.writeFileSync('wear/fixtures/state.json', `${JSON.stringify(state, null, 2)}\n`);
    } else expect(stateFixture).toEqual(state);
  });

  test('ops.json (von der Uhr geschrieben) wird verstanden und ergibt das erwartete Workout', () => {
    const ops = opsFixture.map((o) => parseWatchOp(JSON.stringify(o)));
    expect(ops).not.toContain(null);
    expect(ops.map((o) => o!.t)).toEqual(['start', 'patch', 'patch', 'patch', 'add', 'finish']);
    const start = ops[0] as Extract<WatchOp, { t: 'start' }>;
    const list = ops.slice(1, 5).reduce((l, o) => applyWatchSets(l, o as Extract<WatchOp, { t: 'patch' | 'add' }>), fromWatchWorkout(start.workout).exercises);
    const [bench, row] = list;
    expect(bench.sets.map((s) => [s.weight, s.reps, s.completed])).toEqual([[40, 8, true], [65, 8, false], [65, 8, false]]);
    expect(row.sets).toHaveLength(3);
    expect(row.sets[0]).toMatchObject({ weight: 16, reps: 10, repsRight: 10, completed: true });
    expect(row.sets[2]).toMatchObject({ reps: 10, completed: false, rpe: null, note: '' });
    expect((ops[1] as Extract<WatchOp, { t: 'patch' }>).rest?.total).toBe(120);
  });
});

test('Hin- und Rückweg erhält Struktur, Notiz, Supersatz und Intervall', () => {
  const back = fromWatchWorkout(workout);
  expect(back).toEqual({ name: 'Oberkörper', routineId: 'rt_1', startedAt: workout.id, rest: null, exercises: draft });
});

test('Werte vom letzten Mal und Gewichtsstufen kommen mit; lbs in 5er-Schritten', () => {
  expect(workout.exercises[1].sets[0].prev?.weight).toBe(16);
  expect(workout.exercises[1].sets[1].prev).toBeNull();
  expect(workout.exercises[1].weights.options).toEqual([12, 16, 24]);
  const lbs = toWatchExercises(draft, info, {}, 'lbs');
  expect(lbs[0].weights.step).toBeCloseTo(2.268, 3);
  expect(lbs[1].weights.options).toEqual([12, 16, 24]);
});

test('Vorlagen haben feste Schlüssel, wenn sie so vergeben werden', () => {
  const list = prefillFromLast(routineToDraftExercises([{ exerciseId: 'bench', supersetGroup: null, restSeconds: 90, note: '', interval: null, sets: [] }]), {});
  expect(list[0].sets).toHaveLength(1);
});

const op = (seq: number, extra: Partial<WatchOp> = {}): WatchOp => ({ t: 'finish', src: 'u', seq, at: 1000, wid: 1, ...extra }) as WatchOp;

describe('Reihenfolge und Quittungen', () => {
  test('sortiert, überspringt Quittiertes', () => {
    expect(pendingOps([op(4), op(2), op(3)], { u: 2 }, 2000)).toMatchObject({ ops: [{ seq: 3 }, { seq: 4 }], retry: false });
  });
  test('wartet auf eine fehlende Änderung, aber nicht ewig', () => {
    expect(pendingOps([op(3), op(5)], { u: 2 }, 2000)).toMatchObject({ ops: [{ seq: 3 }], retry: true });
    expect(pendingOps([op(3), op(5)], { u: 2 }, 20_000)).toMatchObject({ ops: [{ seq: 3 }, { seq: 5 }], retry: false });
  });
  test('mehrere Uhren: jede für sich', () => {
    const r = pendingOps([op(1, { src: 'b', at: 500 }), op(1)], {}, 2000);
    expect(r.ops.map((o) => o.src)).toEqual(['b', 'u']);
  });
  test('Quittungen steigen nur und behalten drei Uhren', () => {
    expect(advanceAck({ u: 5 }, op(3))).toEqual({ u: 5 });
    expect(Object.keys(advanceAck({ a: 1, b: 1, c: 1 }, op(1)))).toEqual(['b', 'c', 'u']);
  });
});

test('Änderungen doppelt anwenden schadet nicht; Gelöschtes wird übergangen', () => {
  const patch: Extract<WatchOp, { t: 'patch' }> = {
    t: 'patch', src: 'u', seq: 1, at: 0, wid: 1,
    sets: [
      { ex: '0', key: '0-1', done: true, values: { weight: 65, reps: 7, repsRight: null, duration: null, distance: null } },
      { ex: 'weg', key: 'weg', done: true, values: { weight: 1, reps: 1, repsRight: null, duration: null, distance: null } },
    ],
  };
  const withRpe = draft.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, rpe: 8 })) }));
  const once = applyWatchSets(withRpe, patch);
  expect(once[0].sets[1]).toMatchObject({ weight: 65, reps: 7, completed: true, rpe: 8 });
  expect(applyWatchSets(once, patch)).toEqual(once);
  const add: Extract<WatchOp, { t: 'add' }> = { t: 'add', src: 'u', seq: 2, at: 0, wid: 1, ex: '3', set: { ...workout.exercises[3].sets[0], key: 'neu' } };
  expect(applyWatchSets(applyWatchSets(once, add), add)[3].sets).toHaveLength(2);
});

test('nächste Übung: Supersatz reihum, sonst erst nach dem letzten Satz weiter', () => {
  expect(nextExerciseAfter(draft, '0', '0-0')?.key).toBe('0');
  const lastOpen = draft.map((e) => (e.key === '0' ? { ...e, sets: e.sets.map((s) => ({ ...s, completed: s.key !== '0-2' })) } : e));
  expect(nextExerciseAfter(lastOpen, '0', '0-2')?.key).toBe('1');
  expect(nextExerciseAfter(draft, '1', '1-0')?.key).toBe('2');
  expect(nextExerciseAfter(draft, '2', '2-0')?.key).toBe('1');
  expect(nextExerciseAfter(draft, 'weg', 'x')).toBeUndefined();
});

test.each(['', 'null', '{}', '{"t":"start","src":"u","seq":1,"at":1,"wid":1}', '{"t":"patch","src":"u","seq":1,"at":1,"wid":1}', '{"t":"boom","src":"u","seq":1,"at":1,"wid":1}'])(
  'unlesbare Nachricht wird ignoriert: %s',
  (json) => expect(parseWatchOp(json)).toBeNull(),
);
