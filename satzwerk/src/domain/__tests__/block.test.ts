import { applyAmrap, applyBlockSets, blockSteps, describeResult, describeTimer, setsFromSteps, stepStateAt } from '@/domain/block';
import { addSet, blockIndex, insertExercises, removeBlock, segments } from '@/domain/draft-ops';
import { compareWithRoutine, mergeValues, routineFromWorkout } from '@/domain/routine-diff';
import { draftToRoutineExercises, routineToDraftExercises } from '@/domain/routine';
import { estimateMinutes } from '@/domain/routine-plan';
import { type BlockTimer, type DraftExercise, type DraftSet, emptySet, hasValues, setTimerSeconds, withoutSetTime } from '@/domain/workout';

const ex = (key: string, sets: Partial<DraftSet>[], p: Partial<DraftExercise> = {}): DraftExercise => ({
  key, exerciseId: key, supersetGroup: null, restSeconds: 60, note: '', interval: null,
  sets: sets.map((s, i) => ({ ...emptySet(), key: `${key}${i}`, ...s })), ...p,
});
const block = (timer: BlockTimer | null) => ({ block: { id: 'b', name: 'Test', kind: 'finisher' as const, timer }, supersetGroup: 1 });

describe('Ablauf', () => {
  const two = (timer: BlockTimer) => [ex('a', [{ reps: 5 }, { reps: 5 }], block(timer)), ex('b', [{ duration: 30 }], block(timer))];
  it('Intervall: reihum mit Pause, nach dem letzten keine', () => {
    const steps = blockSteps({ mode: 'interval', work: 40, rest: 20 }, two({ mode: 'interval', work: 40, rest: 20 }));
    expect(steps.map((s) => [s.ex, s.round])).toEqual([[0, 1], [1, 1], [0, 2]]);
    expect(stepStateAt(steps, 0)).toEqual({ phase: 'work', index: 0, remaining: 40 });
    expect(stepStateAt(steps, 45)).toEqual({ phase: 'rest', index: 0, remaining: 15 });
    expect(stepStateAt(steps, 60)).toEqual({ phase: 'work', index: 1, remaining: 40 });
    expect(stepStateAt(steps, 160)).toEqual({ phase: 'done', index: 2, remaining: 0 });
  });
  it('EMOM: jede Minute die nächste Übung', () => {
    const steps = blockSteps({ mode: 'emom', minutes: 5 }, two({ mode: 'emom', minutes: 5 }));
    expect(steps.map((s) => s.ex)).toEqual([0, 1, 0, 1, 0]);
    expect(stepStateAt(steps, 61)).toEqual({ phase: 'work', index: 1, remaining: 59 });
    expect(setsFromSteps(steps, 3, 2)).toEqual([2, 1]);
  });
  it('geführt: Wdh. schaltet man selbst weiter, Zeiten laufen ab; Erledigtes fehlt', () => {
    const list = two({ mode: 'guided' });
    list[0].sets[0].completed = true;
    expect(blockSteps({ mode: 'guided' }, list).map((s) => [s.ex, s.seconds])).toEqual([[0, null], [1, 30]]);
  });
  it('leerer Block ergibt keine Schritte', () => {
    expect(blockSteps({ mode: 'emom', minutes: 3 }, [])).toEqual([]);
  });
});

describe('Ergebnis eintragen', () => {
  it('hakt erledigte Sätze ab, ergänzt fehlende und merkt sich die Zeit', () => {
    const list = [ex('a', [{ reps: 5, weight: 16 }], block({ mode: 'emom', minutes: 4 })), ex('x', [{ reps: 1 }])];
    const out = applyBlockSets(list, ['a'], [2], { seconds: 240, rounds: null, extraReps: null });
    expect(out[0].sets.map((s) => [s.weight, s.reps, s.completed])).toEqual([[16, 5, true], [16, 5, true]]);
    expect(new Set(out[0].sets.map((s) => s.key)).size).toBe(2);
    expect(out[0].block?.result?.seconds).toBe(240);
    expect(out[1]).toBe(list[1]);
  });
  it('AMRAP: volle Runden, Extra-Wdh. der Reihe nach', () => {
    const t = block({ mode: 'amrap', minutes: 8 });
    const list = [ex('a', [{ reps: 10 }], t), ex('b', [{ reps: 4, repsRight: 4 }], t), ex('c', [{ reps: 8 }], t)];
    const out = applyAmrap(list, ['a', 'b', 'c'], { seconds: 480, rounds: 2, extraReps: 15 });
    expect(out.map((e) => e.sets.map((s) => (s.reps ?? 0) + (s.repsRight ?? 0)))).toEqual([[10, 10, 10], [8, 8, 5], [8, 8]]);
    expect(out.every((e) => e.sets.every((s) => s.completed))).toBe(true);
  });
  it('beschreibt Ablauf und Ergebnis', () => {
    expect(describeResult({ seconds: 462, rounds: null, extraReps: null })).toBe('Geschafft in 7:42');
    expect(describeResult({ seconds: 480, rounds: 1, extraReps: 7 })).toBe('1 Runde + 7 Wdh. in 8:00');
    expect(describeTimer({ mode: 'fortime', capMinutes: 12 }, [ex('a', [{}, {}, {}])])).toBe('3 Runden auf Zeit · höchstens 12 min');
  });
});

describe('Einfügen', () => {
  const t = block({ mode: 'amrap', minutes: 8 });
  const wu = [ex('w1', [{ reps: 5 }], t), ex('w2', [{ reps: 5 }], t)];
  const base = [ex('a', [{ reps: 5, completed: true }], { supersetGroup: 1 }), ex('b', [{ reps: 5 }], { supersetGroup: 1 }), ex('c', [{ reps: 5 }])];
  it('Anfang und Ende behalten eigene Supersatz-Nummern', () => {
    const start = insertExercises(base, wu, 'start');
    expect(start.map((e) => [e.key, e.supersetGroup])).toEqual([['w1', 1], ['w2', 1], ['a', 2], ['b', 2], ['c', null]]);
    expect(insertExercises(base, wu, 'end').map((e) => e.key)).toEqual(['a', 'b', 'c', 'w1', 'w2']);
  });
  it('„Jetzt“ landet hinter der aktuellen Übung, ohne den Supersatz zu zerteilen', () => {
    expect(blockIndex(base, 'next')).toBe(2);
    expect(insertExercises(base, wu, 'next').map((e) => e.key)).toEqual(['a', 'b', 'w1', 'w2', 'c']);
    expect(blockIndex([], 'next')).toBe(0);
  });
  it('fasst Blöcke zusammen und entfernt sie bis auf Abgehaktes', () => {
    const list = insertExercises(base, wu, 'next');
    expect(segments(list).map((s) => s.exercises.length)).toEqual([1, 1, 2, 1]);
    const done = list.map((e) => (e.key === 'w1' ? { ...e, sets: e.sets.map((s) => ({ ...s, completed: true })) } : e));
    expect(removeBlock(done, ['w1', 'w2']).map((e) => e.key)).toEqual(['a', 'b', 'w1', 'c']);
  });
});

describe('Routine', () => {
  const t = block({ mode: 'amrap', minutes: 8 });
  const routine = draftToRoutineExercises([ex('a', [{ reps: 10 }], t), ex('b', [{ reps: 5 }], t)]);
  it('behält den Block, aber nicht das Ergebnis', () => {
    const played = applyAmrap(routineToDraftExercises(routine), [], { seconds: 1, rounds: 1, extraReps: null });
    expect(draftToRoutineExercises(played)[0].block).toEqual({ id: 'b', name: 'Test', kind: 'finisher', timer: { mode: 'amrap', minutes: 8 } });
  });
  it('AMRAP-Runden gelten nicht als geänderte Routine', () => {
    const draft = routineToDraftExercises(routine);
    const played = applyAmrap(draft, draft.map((e) => e.key), { seconds: 480, rounds: 5, extraReps: 3 });
    expect(compareWithRoutine(routine, played)).toMatchObject({ sets: [], values: [], structural: false });
    expect(routineFromWorkout(routine, played)[0].sets).toHaveLength(1);
  });
  it('schätzt die Dauer eines Blocks nur einmal', () => {
    expect(estimateMinutes(draftToRoutineExercises([ex('a', [{ reps: 1 }], block({ mode: 'emom', minutes: 20 })), ex('b', [{ reps: 1 }], block({ mode: 'emom', minutes: 20 }))]))).toBe(20);
  });
});

describe('Satzzeit', () => {
  it('wird nicht zur Vorgabe', () => {
    const done = ex('a', [{ reps: 8, weight: 24, duration: 41, completed: true }]);
    expect(withoutSetTime(done.sets[0]).duration).toBeNull();
    expect(withoutSetTime({ ...emptySet(), duration: 60 }).duration).toBe(60);
    expect(addSet([done], 'a')[0].sets[1]).toMatchObject({ reps: 8, weight: 24, duration: null });
    const routine = draftToRoutineExercises([done]);
    expect(routine[0].sets[0].duration).toBeNull();
    expect(compareWithRoutine(routine, [done]).values).toEqual([]);
    expect(mergeValues(routine, [done])).toEqual(routine);
  });
  it('Zeit allein genügt für einen gültigen Satz', () => {
    expect(hasValues({ ...emptySet(), duration: 20 }, 'weight_reps')).toBe(true);
    expect(hasValues({ ...emptySet(), weight: 20 }, 'weight_reps')).toBe(false);
  });
  it('steht still, solange die Uhr angehalten ist', () => {
    expect(setTimerSeconds({ startedAt: 1000, pausedAt: null }, 31_000)).toBe(30);
    expect(setTimerSeconds({ startedAt: 1000, pausedAt: 11_000 }, 99_000)).toBe(10);
  });
});
