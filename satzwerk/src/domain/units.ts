export type Unit = 'kg' | 'lbs';

export const KG_PER_LB = 0.45359237;

/** Intern wird immer in kg gespeichert. */
export function toDisplayWeight(kg: number, unit: Unit): number {
  const v = unit === 'kg' ? kg : kg / KG_PER_LB;
  return Math.round(v * 100) / 100;
}

export function fromDisplayWeight(value: number, unit: Unit): number {
  return unit === 'kg' ? value : value * KG_PER_LB;
}

export function formatWeight(kg: number | null | undefined, unit: Unit): string {
  if (kg === null || kg === undefined) return '–';
  const v = toDisplayWeight(kg, unit);
  // lbs auf 0,5 runden, kg auf 0,25 – reicht für Hantelscheiben.
  const step = unit === 'kg' ? 0.25 : 0.5;
  const r = Math.round(v / step) * step;
  return `${String(Math.round(r * 100) / 100).replace('.', ',')} ${unit}`;
}

/** 90 → "1:30", 3725 → "1:02:05". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** Akzeptiert "90", "1:30", "1:02:05". */
export function parseDuration(input: string): number | null {
  const s = input.trim();
  if (!s) return null;
  if (!/^\d+(:\d{1,2}){0,2}$/.test(s)) return null;
  return s.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
}

/** Tausenderpunkte ohne Intl-Abhängigkeit: 12345.6 → "12.346". */
export function formatNumber(n: number, decimals = 0): string {
  const fixed = Math.abs(n).toFixed(decimals);
  const [int, dec] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${n < 0 ? '−' : ''}${grouped}${dec ? `,${dec}` : ''}`;
}

/** Volumen kompakt: < 10 t in kg, sonst in t. */
export function formatVolume(kg: number, unit: Unit): string {
  const v = toDisplayWeight(kg, unit);
  if (unit === 'kg' && v >= 10000) return `${formatNumber(v / 1000, 1)} t`;
  return `${formatNumber(v)} ${unit}`;
}

/** Workout-Dauer kompakt in Minuten: "68 min". */
export function formatMinutes(totalSeconds: number): string {
  return `${formatNumber(Math.max(1, Math.round(totalSeconds / 60)))} min`;
}

export function formatHours(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.round((totalSeconds % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

export const formatSets = (n: number): string => `${formatNumber(n, n % 1 ? 1 : 0)} ${n === 1 ? 'Satz' : 'Sätze'}`;
