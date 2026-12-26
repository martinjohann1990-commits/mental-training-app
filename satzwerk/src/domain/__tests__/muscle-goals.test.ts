import { MAIN_MUSCLES, mostBehind, muscleGoalRows, OTHER_MUSCLES, parseMuscleGoals, presetGoals, withMuscleGoal } from '@/domain/muscle-goals';

describe('Wochenziele je Muskelgruppe', () => {
  it('jede Gruppe kommt genau einmal vor, Ganzkörper und Ausdauer nicht', () => {
    const all = [...MAIN_MUSCLES, ...OTHER_MUSCLES];
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(18);
    expect(all).not.toContain('cardio');
  });
  it('verwirft ungültige gespeicherte Werte', () => {
    expect(parseMuscleGoals({ chest: 10, lats: 0, biceps: 'x', foo: 5, quads: 2.5, cardio: 3, calves: 99 })).toEqual({ chest: 10 });
    expect(parseMuscleGoals(null)).toEqual({});
  });
  it('0 entfernt ein Ziel, Obergrenze gilt', () => {
    expect(withMuscleGoal({ chest: 1 }, 'chest', 0)).toEqual({});
    expect(withMuscleGoal({}, 'chest', 99)).toEqual({ chest: 40 });
  });
  it('Fortschritt: halbe Sätze zählen, erreicht ab Ziel', () => {
    const rows = muscleGoalRows({ lats: 4, chest: 10 }, [{ muscle: 'chest', sets: 9.5 }, { muscle: 'lats', sets: 4 }, { muscle: 'quads', sets: 8 }]);
    expect(rows).toEqual([
      { muscle: 'chest', sets: 9.5, goal: 10, done: false },
      { muscle: 'lats', sets: 4, goal: 4, done: true },
    ]);
  });
  it('größter Rückstand zuerst', () => {
    const rows = muscleGoalRows(presetGoals(10), [{ muscle: 'chest', sets: 5 }, { muscle: 'lats', sets: 10 }]);
    const behind = mostBehind(rows, 20);
    expect(behind).toHaveLength(10);
    expect(behind[9].muscle).toBe('chest');
    expect(mostBehind(rows, 3)).toHaveLength(3);
  });
});
