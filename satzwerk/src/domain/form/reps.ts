import { isNum, median, type Metrics, percentile } from './pose';

/** Bildnummern einer Wiederholung: Ausgangsposition, Umkehrpunkt, Ende und wie lange die Endposition gehalten wird. */
export type Rep = { start: number; work: number; end: number; settle: number };

const argBest = (s: number[], from: number, to: number, better: (a: number, b: number) => boolean) => {
  let best = -1;
  for (let i = from; i <= to; i++) if (isNum(s[i]) && (best < 0 || better(s[i], s[best]))) best = i;
  return best;
};

/**
 * Wiederholungen in einem Messwert finden. `work` sagt, ob der Umkehrpunkt ein Tief (Kniebeuge)
 * oder ein Hoch (Drücken) ist. Gezählt wird nur, was aus der Ausgangsposition kommt und dorthin zurückkehrt.
 */
export function findReps(signal: number[], times: number[], work: 'min' | 'max', minAmplitude: number): Rep[] {
  const s = work === 'min' ? signal : signal.map((v) => -v);
  const hi = percentile(s, 0.95);
  const range = hi - percentile(s, 0.05);
  if (!(range >= minAmplitude)) return [];
  const enter = hi - Math.max(0.3 * range, 0.6 * minAmplitude);
  const exit = hi - 0.2 * range;

  const dips: { from: number; to: number }[] = [];
  let rested = false;
  let from = -1;
  s.forEach((v, i) => {
    if (!isNum(v)) return;
    if (v > exit) {
      if (from >= 0) dips.push({ from, to: i });
      from = -1;
      rested = true;
    } else if (v < enter && rested && from < 0) from = i;
  });

  const works = dips.map((d) => argBest(s, d.from, d.to, (a, b) => a < b));
  return works.flatMap((w, k) => {
    // Ausgang und Ende sind die höchsten Punkte zwischen den Umkehrpunkten, aber nah an der Bewegung (Pausen zählen nicht).
    const lo = k ? works[k - 1] : 0;
    const up = k + 1 < works.length ? works[k + 1] : s.length - 1;
    let start = argBest(s, lo, w, (a, b) => a > b);
    let end = argBest(s, w, up, (a, b) => a > b);
    for (let i = start; i < w; i++) if (s[i] >= hi - 0.08 * range) start = i;
    for (let i = end; i > w; i--) if (s[i] >= hi - 0.08 * range) end = i;
    // Bis zu 1 s nach dem Ende gehört noch dazu (z. B. Zurücklehnen im Stand).
    let settle = end;
    while (settle < up && times[settle + 1] - times[end] <= 1000 && s[settle + 1] > exit) settle++;
    const sec = (times[end] - times[start]) / 1000;
    return sec >= 0.5 && sec <= 15 ? [{ start, work: w, end, settle }] : [];
  });
}

/** Aussortieren, was keine Wiederholung ist: zum Handy gehen, näher kommen, Körper kaum zu sehen. */
export function plausibleReps(reps: Rep[], m: Metrics, signal: number[], feetFixed: boolean): Rep[] {
  const ankle = median(reps.map((r) => m.ankleX[r.work]));
  return reps.filter((r) => {
    const idx = Array.from({ length: r.end - r.start + 1 }, (_, i) => r.start + i);
    if (idx.filter((i) => isNum(signal[i])).length < idx.length * 0.7) return false;
    // Deutlich größer = kommt aufs Handy zu. Kleiner darf der Rumpf werden: Von vorn verkürzt ihn schon das Vorbeugen.
    const size = m.scale[r.work] || 1;
    if (size > 1.45 || size < 0.35) return false;
    if (!feetFixed || !isNum(ankle)) return true;
    const x = idx.map((i) => m.ankleX[i]).filter(isNum);
    return x.length === 0 || (Math.max(...x) - Math.min(...x) < 0.7 && Math.abs(median(x) - ankle) < 0.9);
  });
}
