import { normalizeSearch } from './exercise-filter';

type WorkoutLite = { id: string; name: string; notes: string; startedAt: Date };
export type SearchEntry<T> = { workout: T; base: string; names: string[]; normNames: string[] };

const MONTHS = ['januar', 'februar', 'maerz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const DAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];

/** Einzelne Zeichen („Tag B“, „3“) nur als ganzes Wort, sonst wäre fast alles ein Treffer. */
const has = (text: string, word: string) => (word.length === 1 ? text.split(' ').includes(word) : text.includes(word));

/** Suchtexte einmal vorbereiten, damit das Tippen auch bei vielen Workouts flüssig bleibt. */
export function buildSearchIndex<T extends WorkoutLite>(workouts: T[], exerciseNames: Map<string, string[]>): SearchEntry<T>[] {
  const cache = new Map<string, string>();
  const norm = (s: string) => {
    let n = cache.get(s);
    if (n === undefined) cache.set(s, (n = normalizeSearch(s)));
    return n;
  };
  return workouts.map((workout) => {
    const names = exerciseNames.get(workout.id) ?? [];
    const d = workout.startedAt;
    const date = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    return { workout, base: `${norm(workout.name)} ${norm(workout.notes)} ${date}`, names, normNames: names.map(norm) };
  });
}

/** Sucht in Name, Notiz, Datum und Übungen. Alle Suchwörter müssen vorkommen. */
export function searchWorkouts<T extends WorkoutLite>(index: SearchEntry<T>[], query: string): { workout: T; matched: string[] }[] {
  const words = normalizeSearch(query).split(' ').filter(Boolean);
  return index.flatMap(({ workout, base, names, normNames }) => {
    // Wörter, die nur über eine Übung passen; diese Übungen werden angezeigt.
    const extra = words.filter((w) => !has(base, w));
    if (!extra.every((w) => normNames.some((n) => has(n, w)))) return [];
    return [{ workout, matched: extra.length ? names.filter((_, i) => extra.some((w) => has(normNames[i], w))) : [] }];
  });
}
