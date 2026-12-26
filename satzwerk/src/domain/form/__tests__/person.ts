/** Berechnete Person für Tests: Gelenkwinkel rein, Körperpunkte wie vom Posenmodell raus. */
import { type PoseFrames, POINTS } from '../pose';

export type Pose = {
  /** Unterschenkel/Oberschenkel/Rumpf gegen die Senkrechte in Grad, positiv = nach vorn bzw. Hüfte nach hinten. */
  shin?: number;
  thigh?: number;
  lean?: number;
  /** Oberarm gegen den Rumpf (0 = hängt am Körper, 180 = über Kopf) und Ellenbogenwinkel. */
  arm?: number;
  elbow?: number;
  heel?: number;
  dx?: number;
};
const rad = (d: number) => (d * Math.PI) / 180;
const L = { shin: 0.22, thigh: 0.22, torso: 0.26, upper: 0.15, fore: 0.13 };

let seed = 1;
const noise = (a: number) => {
  seed = (seed * 16807) % 2147483647;
  return (seed / 2147483647 - 0.5) * 2 * a;
};

/** Seitenansicht, Blick nach rechts (oder gespiegelt). */
export function sideFrame(p: Pose, mirror = false): number[] {
  const { shin = 0, thigh = 0, lean = 0, arm = 0, elbow = 175, heel = 0, dx = 0 } = p;
  const ankle = { x: 0.28 + dx, y: 0.9 };
  const knee = { x: ankle.x + L.shin * Math.sin(rad(shin)), y: ankle.y - L.shin * Math.cos(rad(shin)) };
  const hip = { x: knee.x - L.thigh * Math.sin(rad(thigh)), y: knee.y - L.thigh * Math.cos(rad(thigh)) };
  const sh = { x: hip.x + L.torso * Math.sin(rad(lean)), y: hip.y - L.torso * Math.cos(rad(lean)) };
  // Richtung Schulter→Hüfte, um den Armwinkel nach vorn gedreht.
  const u = { x: -Math.sin(rad(lean)), y: Math.cos(rad(lean)) };
  const rot = (v: { x: number; y: number }, deg: number) => ({ x: v.x * Math.cos(rad(deg)) + v.y * Math.sin(rad(deg)), y: -v.x * Math.sin(rad(deg)) + v.y * Math.cos(rad(deg)) });
  const ua = rot(u, arm);
  const el = { x: sh.x + L.upper * ua.x, y: sh.y + L.upper * ua.y };
  const fa = rot(ua, 180 - elbow);
  const wr = { x: el.x + L.fore * fa.x, y: el.y + L.fore * fa.y };
  const nose = { x: sh.x + 0.05, y: sh.y - 0.09 };
  const pts: Record<number, { x: number; y: number }> = {
    0: nose, 11: sh, 13: el, 15: wr, 23: hip, 25: knee, 27: ankle, 29: { x: ankle.x - 0.03, y: ankle.y + 0.03 - heel }, 31: { x: ankle.x + 0.08, y: ankle.y + 0.03 },
  };
  return pack(pts, 0.015, mirror);
}

/** Vorderansicht: nur, was für Knie, Hüfte und Arme zählt. */
export function frontFrame(p: { depth?: number; kneeGap?: number; shift?: number; elbowL?: number; elbowR?: number; lift?: number; bend?: number }): number[] {
  const { depth = 0, kneeGap = 1, shift = 0, elbowL = 170, elbowR = 170, lift = 0, bend = 0 } = p;
  const cx = 0.28;
  const half = 0.08;
  const hipY = 0.46 + depth * 0.2;
  const shY = hipY - 0.26 * (1 - bend);
  const pts: Record<number, { x: number; y: number }> = { 0: { x: cx + shift, y: shY - 0.09 } };
  ([-1, 1] as const).forEach((s, i) => {
    const elbow = i ? elbowR : elbowL;
    const sh = { x: cx + shift + s * 0.1, y: shY };
    const ua = rad(lift);
    const el = { x: sh.x + s * 0.15 * Math.sin(ua), y: sh.y + 0.15 * Math.cos(ua) };
    const fa = ua + rad(180 - elbow);
    pts[11 + i] = sh;
    pts[13 + i] = el;
    pts[15 + i] = { x: el.x + s * 0.13 * Math.sin(fa), y: el.y + 0.13 * Math.cos(fa) };
    pts[23 + i] = { x: cx + shift + s * 0.05, y: hipY };
    pts[25 + i] = { x: cx + s * half * kneeGap, y: 0.68 + depth * 0.02 };
    pts[27 + i] = { x: cx + s * half, y: 0.9 };
    pts[29 + i] = { x: cx + s * half, y: 0.92 };
    pts[31 + i] = { x: cx + s * half * 1.1, y: 0.94 };
  });
  return pack(pts, 0, false);
}

const ASPECT = 720 / 1280;
function pack(pts: Record<number, { x: number; y: number }>, farOffset: number, mirror: boolean): number[] {
  const out = new Array<number>(POINTS * 3).fill(0);
  for (let i = 0; i < POINTS; i++) {
    const own = pts[i];
    const near = own ?? pts[i - 1];
    if (!near) continue;
    const x = (near.x + (own ? 0 : farOffset) + noise(0.003)) / ASPECT;
    out[i * 3] = mirror ? 1 - x : x;
    out[i * 3 + 1] = near.y + noise(0.003);
    out[i * 3 + 2] = own ? 0.95 : 0.6;
  }
  return out;
}

export const clip = (frames: number[][], fps = 10): PoseFrames => ({ times: frames.map((_, i) => (i * 1000) / fps), points: frames.flat(), width: 720, height: 1280 });

const mix = (a: Pose, b: Pose, t: number): Pose => {
  const out: Pose = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof Pose>) {
    const d = k === 'elbow' ? 175 : 0;
    out[k] = (a[k] ?? d) + ((b[k] ?? d) - (a[k] ?? d)) * t;
  }
  return out;
};
const ease = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;
export const path = (a: Pose, b: Pose, n: number): Pose[] => Array.from({ length: n }, (_, i) => mix(a, b, ease((i + 1) / n)));
export const hold = (a: Pose, n: number): Pose[] => Array.from({ length: n }, () => a);

/** `count` Wiederholungen rest → work → rest, mit kurzer Pause dazwischen. */
export const reps = (rest: Pose, work: Pose, count: number, o: { down?: number; up?: number; pause?: number } = {}): Pose[] =>
  Array.from({ length: count }, () => [...path(rest, work, o.down ?? 15), ...path(work, rest, o.up ?? 12), ...hold(rest, o.pause ?? 4)]).flat();
export const side = (poses: Pose[], mirror = false): PoseFrames => clip(poses.map((p) => sideFrame(p, mirror)));
