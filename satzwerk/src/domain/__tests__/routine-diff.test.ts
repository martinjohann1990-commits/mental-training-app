import { addSet, moveExerciseTo, patchSet, removeExercise, replaceExercise } from '@/domain/draft-ops';
import { type RoutineExerciseData, routineToDraftExercises } from '@/domain/routine';
import { compareWithRoutine, mergeValues, routineFromWorkout } from '@/domain/routine-diff';
import { estimateMinutes, nextRoutine } from '@/domain/routine-plan';

const s = (weight: number | null, reps: number, type: 'normal' | 'warmup' = 'normal') => ({ type, weight, reps, repsRight: null, duration: null, distance: null });
const ex = (exerciseId: string, sets = [s(50, 8), s(50, 8)], over: Partial<RoutineExerciseData> = {}): RoutineExerciseData => ({
  exerciseId, supersetGroup: null, restSeconds: 90, note: '', interval: null, sets, ...over,
});
const routine = [ex('bench'), ex('row'), ex('curl')];
const start = () => routineToDraftExercises(routine);

describe('compareWithRoutine', () => {
  it('unverändertes Workout → keine Änderung', () => {
    const d = compareWithRoutine(routine, start());
    expect(d).toMatchObject({ added: [], removed: [], sets: [], settings: [], values: [], reordered: false, structural: false });
  });
  it('leere Routinen-Übung zählt nicht als Änderung', () => {
    const r = [ex('bench', [])];
    expect(compareWithRoutine(r, routineToDraftExercises(r)).structural).toBe(false);
  });
  it('ersetzt, entfernt, Satz dazu, sortiert', () => {
    let l = start();
    l = replaceExercise(l, l[0].key, 'dip');
    expect(compareWithRoutine(routine, l)).toMatchObject({ added: ['dip'], removed: ['bench'], reordered: false, structural: true });
    l = addSet(start(), start()[0].key);
    const base = start();
    expect(compareWithRoutine(routine, addSet(base, base[1].key)).sets).toEqual([{ exerciseId: 'row', from: 2, to: 3 }]);
    expect(compareWithRoutine(routine, removeExercise(base, base[2].key)).removed).toEqual(['curl']);
    expect(compareWithRoutine(routine, moveExerciseTo(base, base[2].key, 0))).toMatchObject({ reordered: true, structural: true });
  });
  it('nur Werte geändert → nicht strukturell, offene Sätze zählen nicht', () => {
    const l = start();
    expect(compareWithRoutine(routine, patchSet(l, l[0].key, l[0].sets[0].key, { weight: 60 })).values).toEqual([]);
    const d = compareWithRoutine(routine, patchSet(l, l[0].key, l[0].sets[0].key, { weight: 60, completed: true }));
    expect(d).toMatchObject({ values: ['bench'], structural: false });
  });
  it('Pause und Notiz sind Einstellungen', () => {
    const l = start().map((e, i) => (i === 1 ? { ...e, restSeconds: 30 } : e));
    expect(compareWithRoutine(routine, l)).toMatchObject({ settings: ['row'], structural: true });
  });
  it('dieselbe Übung zweimal wird der Reihe nach zugeordnet', () => {
    const twice = [ex('bench'), ex('bench', [s(40, 12)])];
    expect(compareWithRoutine(twice, routineToDraftExercises(twice)).structural).toBe(false);
  });
});

describe('Routine überschreiben', () => {
  it('nicht gemachte Übungen bleiben erhalten', () => {
    const l = start();
    const r = routineFromWorkout(routine, patchSet(l, l[0].key, l[0].sets[0].key, { weight: 60, completed: true }));
    expect(r.map((e) => e.exerciseId)).toEqual(['bench', 'row', 'curl']);
    expect(r[0].sets.map((x) => x.weight)).toEqual([60, 50]);
  });
  it('Intervall-Runden werden nicht zur Vorgabe', () => {
    const emom = [ex('swing', [s(24, 10)], { interval: { mode: 'emom', minutes: 10, repsPerMinute: 10 } })];
    const l = routineToDraftExercises(emom).map((e) => ({ ...e, sets: Array.from({ length: 10 }, (_, i) => ({ ...e.sets[0], key: `k${i}`, completed: true })) }));
    expect(compareWithRoutine(emom, l).structural).toBe(false);
    expect(routineFromWorkout(emom, l)[0].sets).toHaveLength(1);
  });
  it('mergeValues ändert nur Werte abgehakter Sätze', () => {
    let l = start();
    l = patchSet(l, l[0].key, l[0].sets[0].key, { weight: 60, reps: 6, completed: true });
    l = patchSet(l, l[0].key, l[0].sets[1].key, { weight: 99 });
    const r = mergeValues(routine, removeExercise(l, l[2].key));
    expect(r).toHaveLength(3);
    expect(r[0].sets.map((x) => [x.weight, x.reps])).toEqual([[60, 6], [50, 8]]);
  });
});

describe('Startseite', () => {
  it('estimateMinutes: Supersatz pausiert nur einmal pro Runde', () => {
    const single = [ex('a', Array(5).fill(s(1, 1))), ex('b', Array(5).fill(s(1, 1)))];
    const grouped = single.map((e) => ({ ...e, supersetGroup: 1 }));
    expect(estimateMinutes(single)).toBe(20);
    expect(estimateMinutes(grouped)).toBeLessThan(estimateMinutes(single)!);
  });
  it('nextRoutine: reihum im zuletzt genutzten Plan', () => {
    const r = [
      { id: 'x', folderId: null, exercises: [1] },
      { id: 'a', folderId: 'p', exercises: [1] },
      { id: 'leer', folderId: 'p', exercises: [] },
      { id: 'b', folderId: 'p', exercises: [1] },
    ];
    expect(nextRoutine(r, new Map())?.id).toBe('x');
    expect(nextRoutine(r, new Map([['x', 1], ['a', 5]]))?.id).toBe('b');
    expect(nextRoutine(r, new Map([['a', 5], ['b', 9]]))?.id).toBe('a');
    expect(nextRoutine([], new Map())).toBeNull();
  });
});
