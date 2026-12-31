/** Fertige Warm-ups, Finisher und Workouts: Format, Umwandlung in Übungslisten und Filter. Inhalte: src/data/library.ts. */
import type { EquipmentRef, LoggingType } from './catalog';
import { canPerform, type EquipmentConfig } from './equipment';
import { type BlockKind, type BlockTimer, type DraftExercise, type DraftSet, emptySet, newKey, normalizeGroups, type WorkoutBlock } from './workout';

/**
 * [Übung, Menge, Notiz]. Die Menge richtet sich nach der Übung: Wdh. (bei einseitigen je Seite) oder Sekunden;
 * bei Carries und Cardio steht die Einheit dabei („400m“, „300s“). In Intervall-Blöcken gibt die Uhr die Zeit vor.
 */
export type LibraryEntry = readonly [exerciseId: string, amount?: number | `${number}m` | `${number}s`, note?: string];

export type Level = 1 | 2 | 3;
export const LEVELS: Record<Level, string> = { 1: 'Einsteiger', 2: 'Fortgeschritten', 3: 'Anspruchsvoll' };

export type LibraryBlock = {
  id: string;
  name: string;
  kind: BlockKind;
  minutes: number;
  level: Level;
  description: string;
  timer: BlockTimer | null;
  rounds: number;
  entries: readonly LibraryEntry[];
};

/** Klassische Sätze; mehrere Übungen = Supersatz. */
export type LibrarySets = {
  sets: number;
  rest: number;
  entries: readonly LibraryEntry[];
  /** Eigene Menge je Satz (Leiter, Pyramide), gilt für alle Übungen des Teils. */
  ramp?: readonly NonNullable<LibraryEntry[1]>[];
};
export type LibraryPart = LibrarySets | LibraryBlock;

export type LibraryWorkout = {
  id: string;
  name: string;
  minutes: number;
  level: Level;
  description: string;
  /** Verweise auf fertige Blöcke. */
  warmup?: string;
  parts: readonly LibraryPart[];
  finisher?: string;
  cooldown?: string;
};

export type LibraryProgram = { id: string; name: string; level: Level; description: string; workouts: readonly string[] };

export const isBlockPart = (p: LibraryPart): p is LibraryBlock => 'timer' in p;

type TypeOf = (exerciseId: string) => LoggingType;

function valuesOf([, amount]: LibraryEntry, logging: LoggingType): Partial<DraftSet> {
  if (amount === undefined) return {};
  if (typeof amount === 'string') return amount.endsWith('m') ? { distance: parseFloat(amount) } : { duration: parseFloat(amount) };
  if (logging === 'duration') return { duration: amount };
  return logging === 'reps_per_side' ? { reps: amount, repsRight: amount } : { reps: amount };
}

function toExercise(entry: LibraryEntry, typeOf: TypeOf, sets: number, patch: Partial<DraftExercise>, setPatch: Partial<DraftSet> = {}): DraftExercise {
  const values = { ...valuesOf(entry, typeOf(entry[0])), ...setPatch };
  return {
    key: newKey(),
    exerciseId: entry[0],
    supersetGroup: null,
    restSeconds: 0,
    note: entry[2] ?? '',
    interval: null,
    sets: Array.from({ length: sets }, () => ({ ...emptySet(), ...values })),
    ...patch,
  };
}

/** Block → Übungen. Warm-up und Cool-down zählen als Aufwärmsätze, also nicht in Volumen und Wochenziele. */
export function buildBlock(b: LibraryBlock, typeOf: TypeOf): DraftExercise[] {
  const block: WorkoutBlock = { id: newKey(), name: b.name, kind: b.kind, timer: b.timer };
  const n = b.entries.length;
  const type = b.kind === 'warmup' || b.kind === 'cooldown' ? 'warmup' : 'normal';
  const circuit = n > 1 && (b.rounds > 1 || (b.timer !== null && b.timer.mode !== 'guided'));
  return b.entries.map((entry, i) => {
    const sets = b.timer?.mode === 'emom' ? Math.ceil((b.timer.minutes - i) / n) : b.timer?.mode === 'amrap' ? 1 : b.rounds;
    return toExercise(entry, typeOf, sets, { supersetGroup: circuit ? 1 : null, block }, { type, ...(b.timer?.mode === 'interval' ? { duration: b.timer.work } : {}) });
  });
}

/** Alle Teile in Reihenfolge, Verweise aufgelöst. */
export function workoutParts(w: LibraryWorkout, blockById: (id: string) => LibraryBlock | undefined): LibraryPart[] {
  const ref = (id?: string) => (id ? [blockById(id)].filter((b) => !!b) : []);
  return [...ref(w.warmup), ...w.parts, ...ref(w.finisher), ...ref(w.cooldown)];
}

export function buildParts(parts: readonly LibraryPart[], typeOf: TypeOf): DraftExercise[] {
  let group = 0;
  return normalizeGroups(
    parts.flatMap((p) => {
      group += 1;
      const list = isBlockPart(p) ? buildBlock(p, typeOf) : p.entries.map((e) => {
            const made = toExercise(e, typeOf, p.sets, { supersetGroup: p.entries.length > 1 ? 1 : null, restSeconds: p.rest });
            return p.ramp ? { ...made, sets: made.sets.map((s, i) => ({ ...s, ...valuesOf([e[0], p.ramp![i]], typeOf(e[0])) })) } : made;
          });
      return list.map((e) => (e.supersetGroup === null ? e : { ...e, supersetGroup: group }));
    }),
  );
}

/** Trägt bekannte Gewichte ein (z. B. vom letzten Mal); Leeres bleibt leer. */
export function withWeights(exercises: DraftExercise[], weightOf: (exerciseId: string) => number | null): DraftExercise[] {
  return exercises.map((e) => {
    const weight = weightOf(e.exerciseId);
    return weight === null ? e : { ...e, sets: e.sets.map((s) => (s.weight === null ? { ...s, weight } : s)) };
  });
}

/** Geräte, die alle Teile zusammen brauchen. */
export function requiredEquipment(parts: readonly LibraryPart[], equipmentOf: (exerciseId: string) => EquipmentRef[]): EquipmentRef[] {
  return [...new Set(parts.flatMap((p) => p.entries.flatMap(([id]) => equipmentOf(id))))];
}

/** „10 Wdh.“, „8 je Seite“, „0:30“, „400 m“ */
export function describeAmount(entry: LibraryEntry, logging: LoggingType, timer: BlockTimer | null = null): string {
  const v = valuesOf(entry, logging);
  if (timer?.mode === 'interval') return `${timer.work} s`;
  if (v.distance) return `${v.distance.toLocaleString('de-DE')} m`;
  if (v.duration) return v.duration >= 120 && v.duration % 60 === 0 ? `${v.duration / 60} min` : `${v.duration} s`;
  if (v.repsRight) return `${v.reps} je Seite`;
  return v.reps ? `${v.reps} Wdh.` : '';
}

export type LibraryFilter = { gear: EquipmentRef | null; maxMinutes: number | null; level: Level | null; onlyAvailable: boolean };
export const EMPTY_LIBRARY_FILTER: LibraryFilter = { gear: null, maxMinutes: null, level: null, onlyAvailable: true };

export function matchesLibraryFilter(item: { minutes: number; level: Level }, equipment: EquipmentRef[], f: LibraryFilter, config: EquipmentConfig | null): boolean {
  if (f.maxMinutes !== null && item.minutes > f.maxMinutes) return false;
  if (f.level !== null && item.level !== f.level) return false;
  if (f.gear === 'bodyweight' ? equipment.length > 0 : f.gear !== null && !equipment.includes(f.gear)) return false;
  return !(f.onlyAvailable && config && !canPerform(config, equipment));
}
