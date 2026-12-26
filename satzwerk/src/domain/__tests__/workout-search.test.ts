import { buildSearchIndex, searchWorkouts } from '@/domain/workout-search';

const w = (id: string, name: string, date: string, notes = '') => ({ id, name, notes, startedAt: new Date(date) });
const list = [w('1', 'Tag A', '2026-12-24T10:00:00', 'Schulter zwickt'), w('2', 'Tag B', '2026-11-02T10:00:00')];
const names = new Map([['1', ['Bankdrücken (Langhantel)', 'Kniebeuge (Langhantel)']], ['2', ['Kreuzheben (konventionell)']]]);
const index = buildSearchIndex(list, names);
const ids = (q: string) => searchWorkouts(index, q).map((x) => x.workout.id);

describe('Verlauf durchsuchen', () => {
  it('leere Suche zeigt alles', () => expect(ids('  ')).toEqual(['1', '2']));
  it('findet Name, Notiz, Übung und Monat', () => {
    expect(ids('tag b')).toEqual(['2']);
    expect(ids('zwickt')).toEqual(['1']);
    expect(ids('bankdrucken')).toEqual([]);
    expect(ids('Bankdrücken')).toEqual(['1']);
    expect(ids('dezember')).toEqual(['1']);
    expect(ids('Donnerstag 24')).toEqual(['1']);
  });
  it('alle Wörter müssen passen; passende Übungen werden genannt', () => {
    expect(ids('tag langhantel')).toEqual(['1']);
    expect(ids('tag gibtsnicht')).toEqual([]);
    expect(searchWorkouts(index, 'knieb')[0].matched).toEqual(['Kniebeuge (Langhantel)']);
    expect(searchWorkouts(index, 'Tag A')[0].matched).toEqual([]);
  });
});
