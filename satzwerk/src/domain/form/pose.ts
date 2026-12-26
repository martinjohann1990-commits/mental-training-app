/**
 * Körperpunkte aus einem Video → Messwerte je Bild (Winkel, Neigung, Höhen).
 * Gerechnet wird in der Bildebene. Deshalb kommt es auf die Kameraseite an (siehe `detectView`).
 */

/** Je Bild 33 Punkte zu je 3 Werten: x, y (0–1 der Bildbreite/-höhe) und Sichtbarkeit (0–1). */
export type PoseFrames = { times: number[]; points: number[]; width: number; height: number };
export const POINTS = 33;
const STRIDE = POINTS * 3;

const P = { nose: 0, shoulder: [11, 12], elbow: [13, 14], wrist: [15, 16], hip: [23, 24], knee: [25, 26], ankle: [27, 28], heel: [29, 30], toe: [31, 32] } as const;
type Joint = 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'heel' | 'toe';
type XY = { x: number; y: number };

export type View = 'side' | 'front' | 'diagonal';
const VISIBLE = 0.5;
const DEG = 180 / Math.PI;

export const isNum = (v: number) => Number.isFinite(v);

export function percentile(values: number[], p: number): number {
  const v = values.filter(isNum).sort((a, b) => a - b);
  if (v.length === 0) return NaN;
  const i = (v.length - 1) * p;
  const lo = Math.floor(i);
  return v[lo] + (v[Math.ceil(i)] - v[lo]) * (i - lo);
}
export const median = (v: number[]) => percentile(v, 0.5);

const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: XY, b: XY): XY => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Winkel bei b in Grad (0–180). */
export function angleAt(a: XY, b: XY, c: XY): number {
  const d = Math.abs(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x)) * DEG;
  return d > 180 ? 360 - d : d;
}

/** Kurze Lücken auffüllen und Ausreißer glätten (Median über 3, dann Mittel über 3 Bilder). */
export function smooth(raw: number[], maxGap: number): number[] {
  const v = [...raw];
  for (let i = 0; i < v.length; i++) {
    if (isNum(v[i])) continue;
    let j = i;
    while (j < v.length && !isNum(v[j])) j++;
    if (i > 0 && j < v.length && j - i <= maxGap) for (let k = i; k < j; k++) v[k] = v[i - 1] + ((v[j] - v[i - 1]) * (k - i + 1)) / (j - i + 1);
    i = j;
  }
  const pass = (src: number[], f: (w: number[]) => number) => src.map((x, i) => (isNum(x) ? f(src.slice(Math.max(0, i - 1), i + 2).filter(isNum)) : NaN));
  return pass(pass(v, median), (w) => w.reduce((a, b) => a + b, 0) / w.length);
}

export type Metrics = {
  times: number[];
  view: View;
  /** 0 = linke, 1 = rechte Körperseite, die gemessen wird. */
  side: 0 | 1;
  /** Rumpflänge in Bildhöhen: Maßstab für alle Abstände. */
  torso: number;
  knee: number[];
  /** Kleinerer Kniewinkel beider Beine (Ausfallschritt). */
  kneeMin: number[];
  hip: number[];
  elbow: number[];
  /** Winkel zwischen Rumpf und Oberarm. */
  arm: number[];
  /** Rumpfneigung gegen die Senkrechte, positiv = nach vorn (Blickrichtung). */
  lean: number[];
  /** Hüfthöhe über den Knöcheln in Prozent der Standhöhe. */
  hipHeight: number[];
  /** Hüfte über dem Knie, als Anteil der Oberschenkellänge (0 = gleich hoch, negativ = tiefer). */
  hipOverKnee: number[];
  /** Ferse über der Fußspitze, in Rumpflängen. */
  heel: number[];
  /** Hüfte unter der Linie Schulter–Knöchel, in Rumpflängen (negativ = darüber). */
  sag: number[];
  /** Handgelenk über der Schulter, in Rumpflängen. */
  wristOverShoulder: number[];
  /** Nase über den Handgelenken, in Rumpflängen. */
  noseOverWrist: number[];
  /** Knieabstand geteilt durch Knöchelabstand (nur von vorn aussagekräftig). */
  kneeGap: number[];
  /** Seitliche Verschiebung der Hüfte gegenüber den Füßen, in Rumpflängen. */
  shift: number[];
  /** Höhenunterschied der Handgelenke, in Rumpflängen. */
  wristDiff: number[];
  hipX: number[];
  ankleX: number[];
  /** Momentane Rumpflänge geteilt durch den Mittelwert (Abstand zur Kamera). */
  scale: number[];
};

/** Von der Seite liegen die Schultern im Bild fast übereinander, von vorn weit auseinander. */
export function detectView(shoulderToTorso: number): View {
  if (shoulderToTorso >= 0.55) return 'front';
  return shoulderToTorso < 0.38 ? 'side' : 'diagonal';
}

export function computeMetrics(frames: PoseFrames, armDriven: boolean): Metrics | null {
  const n = frames.times.length;
  if (n < 5 || frames.points.length !== n * STRIDE) return null;
  const aspect = frames.width / frames.height;
  const at = (f: number, i: number): (XY & { v: number }) => {
    const o = f * STRIDE + i * 3;
    return { x: frames.points[o] * aspect, y: frames.points[o + 1], v: frames.points[o + 2] };
  };
  const J = (f: number, j: Joint, s: 0 | 1) => at(f, P[j][s]);
  const each = (fn: (f: number) => number) => frames.times.map((_, f) => fn(f));
  const ok = (...p: { v: number }[]) => p.every((q) => q.v >= VISIBLE);
  const dt = median(frames.times.slice(1).map((t, i) => t - frames.times[i]));
  const maxGap = Math.max(1, Math.round(400 / dt));
  const series = (fn: (f: number) => number) => smooth(each(fn), maxGap);

  const midJ = (f: number, j: Joint) => mid(J(f, j, 0), J(f, j, 1));
  const torsoAt = each((f) => (ok(J(f, 'shoulder', 0)) || ok(J(f, 'shoulder', 1)) ? dist(midJ(f, 'shoulder'), midJ(f, 'hip')) : NaN));
  const torso = median(torsoAt);
  if (!isNum(torso) || torso <= 0.02) return null;
  const view = detectView(median(each((f) => Math.abs(J(f, 'shoulder', 0).x - J(f, 'shoulder', 1).x) + Math.abs(J(f, 'shoulder', 0).y - J(f, 'shoulder', 1).y) * 0.5)) / torso);

  // Gemessene Seite: die besser sichtbare; bei Armübungen von vorn der Arm, der sich bewegt.
  const joints: Joint[] = armDriven ? ['shoulder', 'elbow', 'wrist', 'hip'] : ['shoulder', 'hip', 'knee', 'ankle'];
  const seen = ([0, 1] as const).map((s) => each((f) => Math.min(...joints.map((j) => J(f, j, s).v))).reduce((a, b) => a + b, 0) / n);
  const elbowRaw = (s: 0 | 1) => each((f) => (ok(J(f, 'shoulder', s), J(f, 'elbow', s), J(f, 'wrist', s)) ? angleAt(J(f, 'shoulder', s), J(f, 'elbow', s), J(f, 'wrist', s)) : NaN));
  let side: 0 | 1 = seen[1] > seen[0] ? 1 : 0;
  if (armDriven && view !== 'side') {
    const move = ([0, 1] as const).map((s) => {
      const e = smooth(elbowRaw(s), maxGap);
      return (percentile(e, 0.95) - percentile(e, 0.05)) * seen[s];
    });
    if (isNum(move[0]) && isNum(move[1])) side = move[1] > move[0] ? 1 : 0;
  }

  const S = (f: number, j: Joint) => J(f, j, side);
  const ang = (a: Joint, b: Joint, c: Joint, s?: 0 | 1) => (f: number) => {
    const [p, q, r] = [a, b, c].map((j) => J(f, j, s ?? side));
    return ok(p, q, r) ? angleAt(p, q, r) : NaN;
  };
  // Blickrichtung über die Füße (Fußspitze vor Ferse), sonst über die Nase.
  const feet = median(each((f) => (ok(S(f, 'toe'), S(f, 'heel')) ? S(f, 'toe').x - S(f, 'heel').x : NaN)));
  const nose = median(each((f) => at(f, P.nose).x - S(f, 'shoulder').x));
  const facing = (isNum(feet) && Math.abs(feet) > 0.05 * torso ? feet : nose) < 0 ? -1 : 1;

  const ankleY = (f: number) => (view === 'side' ? S(f, 'ankle') : midJ(f, 'ankle')).y;
  const hipP = (f: number) => (view === 'side' ? S(f, 'hip') : midJ(f, 'hip'));
  const rawHeight = series((f) => (ok(S(f, 'hip'), S(f, 'ankle')) ? ankleY(f) - hipP(f).y : NaN));
  const standing = percentile(rawHeight, 0.95);
  const kneeL = ang('hip', 'knee', 'ankle', 0);
  const kneeR = ang('hip', 'knee', 'ankle', 1);

  return {
    times: frames.times,
    view,
    side,
    torso,
    knee: series(ang('hip', 'knee', 'ankle')),
    kneeMin: series((f) => {
      const v = [kneeL(f), kneeR(f)].filter(isNum);
      return v.length ? Math.min(...v) : NaN;
    }),
    hip: series(ang('shoulder', 'hip', 'knee')),
    elbow: smooth(elbowRaw(side), maxGap),
    arm: series(ang('hip', 'shoulder', 'elbow')),
    lean: series((f) => (ok(S(f, 'shoulder'), S(f, 'hip')) ? Math.atan2((S(f, 'shoulder').x - S(f, 'hip').x) * facing, S(f, 'hip').y - S(f, 'shoulder').y) * DEG : NaN)),
    hipHeight: rawHeight.map((h) => (h / standing) * 100),
    hipOverKnee: series((f) => (ok(S(f, 'hip'), S(f, 'knee')) ? (S(f, 'knee').y - S(f, 'hip').y) / dist(S(f, 'hip'), S(f, 'knee')) : NaN)),
    heel: series((f) => (ok(S(f, 'heel'), S(f, 'toe')) ? (S(f, 'toe').y - S(f, 'heel').y) / torso : NaN)),
    sag: series((f) => {
      const [s, h, a] = [S(f, 'shoulder'), S(f, 'hip'), S(f, 'ankle')];
      if (!ok(s, h, a) || Math.abs(a.x - s.x) < 0.5 * torso) return NaN;
      return (h.y - (s.y + ((a.y - s.y) * (h.x - s.x)) / (a.x - s.x))) / torso;
    }),
    wristOverShoulder: series((f) => (ok(S(f, 'wrist'), S(f, 'shoulder')) ? (S(f, 'shoulder').y - S(f, 'wrist').y) / torso : NaN)),
    noseOverWrist: series((f) => (ok(at(f, P.nose), S(f, 'wrist')) ? (S(f, 'wrist').y - at(f, P.nose).y) / torso : NaN)),
    kneeGap: series((f) => {
      const gap = Math.abs(J(f, 'ankle', 0).x - J(f, 'ankle', 1).x);
      return ok(J(f, 'knee', 0), J(f, 'knee', 1), J(f, 'ankle', 0), J(f, 'ankle', 1)) && gap > 0.15 * torso ? Math.abs(J(f, 'knee', 0).x - J(f, 'knee', 1).x) / gap : NaN;
    }),
    shift: series((f) => (ok(J(f, 'hip', 0), J(f, 'hip', 1), J(f, 'ankle', 0), J(f, 'ankle', 1)) ? (midJ(f, 'hip').x - midJ(f, 'ankle').x) / torso : NaN)),
    wristDiff: series((f) => (ok(J(f, 'wrist', 0), J(f, 'wrist', 1)) ? Math.abs(J(f, 'wrist', 0).y - J(f, 'wrist', 1).y) / torso : NaN)),
    hipX: series((f) => hipP(f).x / torso),
    ankleX: series((f) => (ok(S(f, 'ankle')) ? (view === 'side' ? S(f, 'ankle') : midJ(f, 'ankle')).x / torso : NaN)),
    scale: smooth(torsoAt.map((t) => t / torso), maxGap),
  };
}

/** Punkte eines Bildes für das Strichmännchen (0–1), nächstgelegenes Bild zum Zeitpunkt. */
export function skeletonAt(frames: PoseFrames, timeMs: number): { x: number; y: number; v: number }[] {
  let best = 0;
  frames.times.forEach((t, i) => {
    if (Math.abs(t - timeMs) < Math.abs(frames.times[best] - timeMs)) best = i;
  });
  return Array.from({ length: POINTS }, (_, i) => {
    const o = best * STRIDE + i * 3;
    return { x: frames.points[o], y: frames.points[o + 1], v: frames.points[o + 2] };
  });
}

export const BONES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32],
];
