/** Tempo, Watt und Bestzeiten für Cardio. Rein und testbar; Distanzen in Metern, Zeiten in Sekunden. */
import type { HistorySet } from './stats';
import { formatDuration, formatNumber } from './units';

type Style = {
  /** Eingabe und Anzeige der Distanz. */
  unit: 'm' | 'km';
  /** Tempo je so vielen Metern, null = km/h. */
  per: 100 | 500 | 1000 | null;
  watts?: boolean;
  /** Übliche Distanzen für Bestzeiten. */
  distances: number[];
};

const ERG: Style = { unit: 'm', per: 500, watts: true, distances: [500, 1000, 2000, 5000, 6000, 10000, 21097] };
const RUN: Style = { unit: 'km', per: 1000, distances: [1000, 3000, 5000, 10000, 21097, 42195] };
const RIDE: Style = { unit: 'km', per: null, distances: [5000, 10000, 20000, 40000] };
const SWIM: Style = { unit: 'm', per: 100, distances: [100, 200, 400, 1000, 1500] };

const STYLES: Record<string, Style> = {
  rowing_machine: ERG,
  ski_erg: ERG,
  cycling: RIDE,
  air_bike: RIDE,
  elliptical: RIDE,
  swimming: SWIM,
};

export const cardioStyle = (exerciseId: string): Style => STYLES[exerciseId] ?? RUN;

/** Leistung nach der Concept2-Formel: 2,80 / (Sekunden je Meter)³. */
export function ergWatts(distance: number, seconds: number): number {
  return 2.8 / Math.pow(seconds / distance, 3);
}

/** „2:05 /500 m“, „5:12 /km“ oder „28,4 km/h“ aus einem Tempo in m/s. */
export function formatSpeed(metersPerSecond: number, exerciseId: string): string {
  const { per } = cardioStyle(exerciseId);
  if (per === null) return `${formatNumber(metersPerSecond * 3.6, 1)} km/h`;
  return `${formatDuration(per / metersPerSecond)} /${per === 1000 ? 'km' : `${per} m`}`;
}

/** Zeile unter dem Satz: Tempo und je nach Gerät Watt bzw. km/h. null, wenn Distanz oder Zeit fehlt. */
export function describePace(exerciseId: string, distance: number | null, seconds: number | null): string | null {
  if (!distance || !seconds || distance < 0 || seconds < 0) return null;
  const { per, watts } = cardioStyle(exerciseId);
  const speed = distance / seconds;
  const pace = formatSpeed(speed, exerciseId);
  if (watts) return `${pace} · ${formatNumber(ergWatts(distance, seconds))} W`;
  return per === 1000 ? `${pace} · ${formatNumber(speed * 3.6, 1)} km/h` : pace;
}

/** Distanz in der üblichen Einheit: „2.000 m“, „5,25 km“. */
export function formatDistance(meters: number, exerciseId: string): string {
  if (cardioStyle(exerciseId).unit === 'm') return `${formatNumber(meters, meters % 1 ? 1 : 0)} m`;
  const km = Math.round(meters / 10) / 100;
  return `${String(km).replace('.', ',')} km`;
}

export type BestTime = { distance: number; seconds: number; date: number; workoutId: string };

/** Bestzeit je üblicher Distanz. Zählt nur Sätze, die die Distanz auf 1 % genau treffen. */
export function bestTimes(history: HistorySet[], exerciseId: string): BestTime[] {
  const best = new Map<number, BestTime>();
  for (const s of history) {
    if (s.exerciseId !== exerciseId || !s.distance || !s.duration) continue;
    const distance = cardioStyle(exerciseId).distances.find((d) => Math.abs(s.distance! - d) <= d * 0.01);
    if (distance === undefined) continue;
    const cur = best.get(distance);
    if (!cur || s.duration < cur.seconds) best.set(distance, { distance, seconds: s.duration, date: s.startedAt, workoutId: s.workoutId });
  }
  return [...best.values()].sort((a, b) => a.distance - b.distance);
}
