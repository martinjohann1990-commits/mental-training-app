import { bestTimes, describePace, ergWatts, formatDistance, formatSpeed } from '@/domain/cardio';
import { liveRecords } from '@/domain/live-records';
import { exerciseSessions, type HistorySet, personalRecords } from '@/domain/stats';
import { emptySet } from '@/domain/workout';

const set = (p: Partial<HistorySet>): HistorySet => ({
  workoutId: 'w1', startedAt: 1, endedAt: 2, exerciseId: 'rowing_machine', type: 'normal',
  weight: null, reps: null, repsRight: null, duration: null, distance: null, ...p,
});

describe('Tempo und Watt', () => {
  it('rechnet wie das Ergometer: 2:05 /500 m ≈ 179 W', () => {
    expect(ergWatts(500, 125)).toBeCloseTo(179.2, 1);
    expect(describePace('rowing_machine', 2000, 500)).toBe('2:05 /500 m · 179 W');
  });
  it('nutzt je Gerät die übliche Einheit', () => {
    expect(describePace('running', 5000, 1500)).toBe('5:00 /km · 12,0 km/h');
    expect(describePace('swimming', 1000, 1200)).toBe('2:00 /100 m');
    expect(describePace('cycling', 20000, 2400)).toBe('30,0 km/h');
    expect(formatSpeed(4, 'rowing_machine')).toBe('2:05 /500 m');
  });
  it('ohne Distanz oder Zeit kein Tempo', () => {
    expect(describePace('running', null, 60)).toBeNull();
    expect(describePace('running', 1000, 0)).toBeNull();
  });
  it('Distanz in m bzw. km', () => {
    expect(formatDistance(2000, 'rowing_machine')).toBe('2.000 m');
    expect(formatDistance(5250, 'running')).toBe('5,25 km');
  });
});

describe('Bestzeiten', () => {
  it('nimmt je Distanz die schnellste Zeit und ignoriert andere Distanzen', () => {
    const h = [
      set({ workoutId: 'a', distance: 2000, duration: 480 }),
      set({ workoutId: 'b', distance: 2000, duration: 465 }),
      set({ workoutId: 'c', distance: 1800, duration: 300 }),
      set({ workoutId: 'd', distance: 505, duration: 100 }),
      set({ workoutId: 'e', distance: 2000, duration: 400, exerciseId: 'ski_erg' }),
    ];
    expect(bestTimes(h, 'rowing_machine').map((b) => [b.distance, b.seconds, b.workoutId])).toEqual([[500, 100, 'd'], [2000, 465, 'b']]);
  });
});

describe('Satzzeit ist keine Leistung', () => {
  const pushUps = set({ exerciseId: 'push_up', reps: 20, duration: 45 });
  it('zählt bei Wiederholungen nicht als längste Dauer', () => {
    expect(exerciseSessions([pushUps], 'push_up')[0].maxDuration).toBeNull();
    expect(exerciseSessions([set({ exerciseId: 'plank', duration: 60 })], 'plank')[0].maxDuration).toBe(60);
  });
  it('löst keinen Dauer-Rekord aus, schnelleres Rudern aber schon', () => {
    const ex = (exerciseId: string, values: object) => ({ key: exerciseId, exerciseId, supersetGroup: null, restSeconds: 0, note: '', interval: null, sets: [{ ...emptySet(), key: 's', completed: true, ...values }] });
    expect(liveRecords([pushUps], [ex('push_up', { reps: 15, duration: 90 })]).size).toBe(0);
    const before = [set({ distance: 500, duration: 120 })];
    expect(liveRecords(before, [ex('rowing_machine', { distance: 500, duration: 110 })]).get('s')).toMatchObject({ kind: 'speed' });
  });
  it('Tempo nur ohne Gewicht (Carries sind kein Lauf)', () => {
    expect(personalRecords(exerciseSessions([set({ exerciseId: 'c', weight: 24, distance: 200, duration: 60 })], 'c')).map((r) => r.kind)).not.toContain('speed');
  });
});
