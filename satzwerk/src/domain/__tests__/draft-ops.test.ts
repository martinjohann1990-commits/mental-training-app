import {
  addExercises, addSet, applyIntervalResult, moveExercise, patchSet, removeExercise, toggleSetComplete,
  alignPrevious, fillOpenSets, insertSet, moveExerciseTo, removeSet, replaceExercise, replaceOpenSets, restoreExercise, setWarmups, setWeight,
} from '@/domain/draft-ops';
import { draftToRoutineExercises, routineToDraftExercises } from '@/domain/routine';
import { toggleSupersetWithNext } from '@/domain/workout';

describe('draft-ops', () => {
  const base = () => addExercises([], ['bench', 'row', 'curl']);

  it('addSet übernimmt Werte des letzten Satzes', () => {
    let l = base();
    const [ex] = l;
    l = patchSet(l, ex.key, ex.sets[0].key, { weight: 80, reps: 8 });
    l = addSet(l, ex.key);
    expect(l[0].sets[1]).toMatchObject({ weight: 80, reps: 8, completed: false });
  });

  it('Abhaken übernimmt leere Felder aus „letztes Mal“', () => {
    const l = base();
    const ex = l[0];
    const r = toggleSetComplete(l, ex.key, ex.sets[0].key, 'weight_reps', {
      weight: 70, reps: 10, repsRight: null, duration: null, distance: null,
    });
    expect(r![0].sets[0]).toMatchObject({ weight: 70, reps: 10, completed: true });
    // und wieder aufhaken
    const r2 = toggleSetComplete(r!, ex.key, ex.sets[0].key, 'weight_reps', null);
    expect(r2![0].sets[0].completed).toBe(false);
  });

  it('Abhaken ohne Werte schlägt fehl (null)', () => {
    const l = base();
    expect(toggleSetComplete(l, l[0].key, l[0].sets[0].key, 'weight_reps', null)).toBeNull();
  });

  it('Verschieben/Entfernen löst kaputte Supersätze auf', () => {
    let l = toggleSupersetWithNext(base(), 0); // bench+row
    expect(l.map((e) => e.supersetGroup)).toEqual([1, 1, null]);
    l = removeExercise(l, l[1].key);
    expect(l.map((e) => e.supersetGroup)).toEqual([null, null]);
    expect(moveExercise(l, l[0].key, 1).map((e) => e.exerciseId)).toEqual(['curl', 'bench']);
    expect(moveExercise(l, l[0].key, -1)).toBe(l);
  });

  it('EMOM-Ergebnis erzeugt einen Satz pro Minute', () => {
    const l = base();
    const r = applyIntervalResult(l, l[0].key, { mode: 'emom', minutes: 5, repsPerMinute: 6 }, { totalReps: null });
    expect(r[0].sets).toHaveLength(5);
    expect(r[0].sets.every((s) => s.completed && s.reps === 6)).toBe(true);
  });

  it('Tabata verteilt Gesamt-Wdh. auf Runden', () => {
    const l = base();
    const r = applyIntervalResult(l, l[0].key, { mode: 'tabata', workSeconds: 20, restSeconds: 10, rounds: 4 }, { totalReps: 10 });
    expect(r[0].sets.map((s) => s.reps)).toEqual([3, 3, 2, 2]);
  });
});

describe('Routine ↔ Entwurf', () => {
  it('Round-Trip erhält Vorgaben und Supersätze', () => {
    const routine = [
      { exerciseId: 'a', supersetGroup: 1, restSeconds: 60, note: 'n', interval: null,
        sets: [{ type: 'warmup' as const, weight: 40, reps: 10, repsRight: null, duration: null, distance: null }] },
      { exerciseId: 'b', supersetGroup: 1, restSeconds: 60, note: '', interval: null, sets: [] },
    ];
    const draft = routineToDraftExercises(routine);
    expect(draft[1].sets).toHaveLength(1);
    expect(draft[0].sets[0]).toMatchObject({ type: 'warmup', weight: 40, reps: 10, completed: false });
    const back = draftToRoutineExercises(draft);
    expect(back[0]).toEqual(routine[0]);
    expect(back[1].supersetGroup).toBe(1);
  });
  it('„Als Routine speichern“ übernimmt nur abgehakte Sätze', () => {
    const draft = routineToDraftExercises([
      { exerciseId: 'a', supersetGroup: null, restSeconds: 90, note: '', interval: null,
        sets: [{ type: 'normal', weight: 50, reps: 5, repsRight: null, duration: null, distance: null }] },
    ]);
    expect(draftToRoutineExercises(draft, true)).toEqual([]);
  });
});

describe('Übungen bearbeiten', () => {
  const base = () => addExercises([], ['a', 'b', 'c', 'd']);

  it('ersetzen behält Sätze/Wdh./Pause, leert das Gewicht', () => {
    let l = base();
    l = patchSet(l, l[0].key, l[0].sets[0].key, { weight: 80, reps: 8 });
    l = addSet(l, l[0].key);
    const r = replaceExercise(l, l[0].key, 'neu');
    expect(r).toHaveLength(4);
    expect(r[0]).toMatchObject({ exerciseId: 'neu', restSeconds: 90 });
    expect(r[0].sets.map((s) => [s.weight, s.reps])).toEqual([[null, 8], [null, 8]]);
  });
  it('ersetzen lässt abgehakte Sätze bei der alten Übung', () => {
    let l = base();
    l = patchSet(l, l[0].key, l[0].sets[0].key, { weight: 80, reps: 8, completed: true });
    l = addSet(l, l[0].key);
    const r = replaceExercise(l, l[0].key, 'neu');
    expect(r.map((e) => e.exerciseId)).toEqual(['a', 'neu', 'b', 'c', 'd']);
    expect(r[0].sets).toHaveLength(1);
    expect(r[1].sets.every((s) => !s.completed)).toBe(true);
  });
  it('frei verschieben; auseinandergezogene Supersätze werden gelöst', () => {
    const l = toggleSupersetWithNext(base(), 0);
    expect(moveExerciseTo(l, l[3].key, 0).map((e) => [e.exerciseId, e.supersetGroup])).toEqual([['d', null], ['a', 1], ['b', 1], ['c', null]]);
    expect(moveExerciseTo(l, l[3].key, 1).every((e) => e.supersetGroup === null)).toBe(true);
    expect(moveExerciseTo(l, l[3].key, 9)).toBe(l);
  });
  it('Rückgängig stellt Übung samt Supersatz und Satz wieder her', () => {
    const before = toggleSupersetWithNext(base(), 1);
    const after = removeExercise(before, before[1].key);
    expect(after.every((e) => e.supersetGroup === null)).toBe(true);
    const undone = restoreExercise(after, before, before[1].key);
    expect(undone.map((e) => [e.exerciseId, e.supersetGroup])).toEqual([['a', null], ['b', 1], ['c', 1], ['d', null]]);
    expect(restoreExercise(undone, before, before[1].key)).toBe(undone);
    const set = before[0].sets[0];
    const removed = removeSet(before, before[0].key, set.key);
    expect(insertSet(removed, before[0].key, 0, set)[0].sets).toEqual([set]);
  });
  it('Gewicht zieht gleiche/leere Folgesätze mit, Pyramide bleibt', () => {
    let l = base();
    const k = l[0].key;
    l = addSet(addSet(addSet(l, k), k), k);
    const keys = l[0].sets.map((s) => s.key);
    l = patchSet(l, k, keys[2], { weight: 30 });
    l = patchSet(l, k, keys[3], { completed: true });
    expect(setWeight(l, k, keys[0], 20, true)[0].sets.map((s) => s.weight)).toEqual([20, 20, 30, null]);
    expect(setWeight(l, k, keys[0], 20, false)[0].sets.map((s) => s.weight)).toEqual([20, null, 30, null]);
  });
  it('Aufwärmsätze, Empfehlung und 1RM-Test', () => {
    let l = base();
    const k = l[0].key;
    l = setWarmups(l, k, [{ weight: 20, reps: 10 }, { weight: 40, reps: 5 }]);
    l = setWarmups(l, k, [{ weight: 30, reps: 10 }]);
    expect(l[0].sets.map((s) => s.type)).toEqual(['warmup', 'normal']);
    l = fillOpenSets(l, k, { weight: 60, reps: 8 }, true);
    expect(l[0].sets.map((s) => [s.weight, s.reps, s.repsRight])).toEqual([[30, 10, null], [60, 8, 8]]);
    l = replaceOpenSets(l, k, [{ weight: 50, reps: 5, attempt: false }, { weight: 100, reps: 1, attempt: true }], false);
    expect(l[0].sets.map((s) => [s.type, s.weight])).toEqual([['warmup', 50], ['normal', 100]]);
  });
  it('„Vorher“ verrutscht nicht durch zusätzliche Aufwärmsätze', () => {
    const prev = [{ type: 'normal' as const, n: 1 }, { type: 'normal' as const, n: 2 }];
    expect(alignPrevious([{ type: 'warmup' }, { type: 'normal' }, { type: 'drop' }, { type: 'normal' }], prev).map((p) => p?.n ?? null)).toEqual([null, 1, 2, null]);
  });
});
