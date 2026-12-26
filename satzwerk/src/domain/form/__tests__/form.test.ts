import { BUILTIN_EXERCISES } from '@/data/exercises';

import { analyzeForm, type FormResult } from '../analyze';
import { angleAt, type PoseFrames, smooth } from '../pose';
import { PROFILE_BY_EXERCISE, profileFor, PROFILES } from '../profiles';
import { findReps } from '../reps';
import { cleanReps, keyMoments, repsText, summary } from '../report';
import { clip, frontFrame, hold, path, type Pose, reps, side } from './person';

const run = (id: string, f: PoseFrames): FormResult => {
  const o = analyzeForm(f, profileFor(id)!);
  if (!o.ok) throw new Error(`${o.title}: ${o.text}`);
  return o.result;
};
const ids = (r: FormResult) => r.findings.map((f) => f.id).sort();

const STAND: Pose = {};
const SQUAT: Pose = { shin: 32, thigh: 86, lean: 35 };
const HINGE: Pose = { shin: 0, thigh: 28, lean: 72 };
const PLANK_TOP: Pose = { shin: 74, thigh: -74, lean: 74, arm: 74, elbow: 172 };

describe('Grundlagen', () => {
  it('jede zugeordnete Übung gibt es, jede Prüfungs-ID ist je Profil eindeutig', () => {
    const known = new Set(BUILTIN_EXERCISES.map((e) => e.id));
    expect([...PROFILE_BY_EXERCISE.keys()].filter((id) => !known.has(id))).toEqual([]);
    for (const p of Object.values(PROFILES)) expect(new Set(p.checks.map((c) => c.id)).size).toBe(p.checks.length);
    expect(profileFor('running')).toBeNull();
    expect(profileFor('eigene', 'squat')?.key).toBe('squat');
  });
  it('Winkel', () => {
    expect(angleAt({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 })).toBeCloseTo(90);
    expect(angleAt({ x: -1, y: 0.1 }, { x: 0, y: 0 }, { x: -1, y: -0.1 })).toBeCloseTo(11.42, 1);
  });
  it('füllt kurze Lücken, lange nicht', () => {
    expect(smooth([1, NaN, 3, 3, 3], 2).every(Number.isFinite)).toBe(true);
    expect(smooth([1, 1, NaN, NaN, NaN, NaN, 3], 2).filter(Number.isNaN)).toHaveLength(4);
  });
  it('zählt nur vollständige Wiederholungen', () => {
    const t = Array.from({ length: 60 }, (_, i) => i * 100);
    const wave = t.map((_, i) => 130 + 50 * Math.cos((i / 20) * 2 * Math.PI));
    expect(findReps(wave, t, 'min', 30)).toHaveLength(3);
    expect(findReps(wave.slice(0, 50), t, 'min', 30)).toHaveLength(2);
    expect(findReps(wave, t, 'min', 150)).toHaveLength(0);
  });
});

describe('Kniebeuge von der Seite', () => {
  it.each([false, true])('saubere Wiederholungen, gespiegelt: %s', (mirror) => {
    const r = run('kb_goblet_squat', side([...hold(STAND, 6), ...reps(STAND, SQUAT, 5)], mirror));
    expect(r.view).toBe('side');
    expect(r.reps).toHaveLength(5);
    expect(ids(r)).toEqual([]);
    expect(r.good).toContain('Gute Tiefe');
  });
  it('erkennt halbe, vorgebeugte und schnelle Wiederholungen und nennt die richtigen', () => {
    const half: Pose = { shin: 22, thigh: 50, lean: 25 };
    const bent: Pose = { shin: 15, thigh: 88, lean: 68 };
    const f = side([...hold(STAND, 6), ...reps(STAND, SQUAT, 2), ...reps(STAND, half, 1), ...reps(STAND, bent, 1), ...reps(STAND, SQUAT, 1, { down: 4 })]);
    const r = run('kb_goblet_squat', f);
    expect(r.reps).toHaveLength(5);
    expect(r.findings.map((x) => [x.id, x.reps])).toEqual([
      ['lean', [4]],
      ['depth', [3]],
      ['tempo', [5]],
    ]);
    const depth = r.findings[1];
    expect(Math.abs(depth.atMs - r.reps[2].workMs)).toBeLessThan(150);
  });
  it('Fersen', () => expect(ids(run('bw_squat', side([...hold(STAND, 6), ...reps(STAND, { ...SQUAT, heel: 0.05 }, 3)])))).toEqual(['heels']));
  it('Langhantel darf weiter vorgebeugt sein', () => {
    const f = side([...hold(STAND, 6), ...reps(STAND, { ...SQUAT, lean: 56 }, 3)]);
    expect(ids(run('back_squat', f))).toEqual([]);
    expect(ids(run('bw_squat', f))).toEqual(['lean']);
  });
  it('Weg zum Handy und zurück zählt nicht', () => {
    const walk = [...path({ dx: 0.25 }, STAND, 10)];
    const bow: Pose = { dx: 0.3, shin: 25, thigh: 80, lean: 60 };
    const f = side([...walk, ...hold(STAND, 5), ...reps(STAND, SQUAT, 4), ...path(STAND, { dx: 0.3 }, 10), ...path({ dx: 0.3 }, bow, 8), ...path(bow, { dx: 0.3 }, 8)]);
    expect(run('kb_goblet_squat', f).reps).toHaveLength(4);
  });
});

describe('Kniebeuge von vorn', () => {
  const cycle = (over: object, n = 3) => clip([...Array(6).fill(0), ...Array.from({ length: n * 30 }, (_, i) => (1 - Math.cos((i / 30) * 2 * Math.PI)) / 2), 0, 0, 0].map((d) => frontFrame({ depth: d, ...Object.fromEntries(Object.entries(over).map(([k, [a, b]]) => [k, a + (b - a) * d])) })));
  it('stabile Knie', () => {
    const r = run('kb_goblet_squat', cycle({ kneeGap: [1, 1.2] }));
    expect(r.view).toBe('front');
    expect(r.reps).toHaveLength(3);
    expect(ids(r)).toEqual([]);
    expect(r.good).not.toContain('Gute Tiefe');
  });
  it('vorgebeugt wirkt der Rumpf von vorn kürzer, die Wiederholung zählt trotzdem', () => {
    const r = run('back_squat', cycle({ kneeGap: [1, 1.1], bend: [0, 0.5] }));
    expect(r.reps).toHaveLength(3);
    expect(ids(r)).toEqual([]);
  });
  it('Knie nach innen und Hüfte zur Seite', () => {
    expect(ids(run('kb_goblet_squat', cycle({ kneeGap: [1, 0.6] })))).toEqual(['knees']);
    expect(ids(run('kb_goblet_squat', cycle({ kneeGap: [1, 1.1], shift: [0, 0.08] })))).toEqual(['shift']);
  });
});

describe('Hüftbeuge, Kreuzheben, Swing', () => {
  it('rumänisches Kreuzheben sauber und mit Kniebeuge', () => {
    expect(ids(run('romanian_deadlift', side([...hold(STAND, 6), ...reps(STAND, HINGE, 4)])))).toEqual([]);
    expect(ids(run('romanian_deadlift', side([...hold(STAND, 6), ...reps(STAND, { shin: 30, thigh: 70, lean: 50 }, 3)])))).toEqual(['squatty']);
  });
  it('oben zurückgelehnt', () => {
    const back: Pose = { lean: -20 };
    expect(ids(run('romanian_deadlift', side([...hold(back, 6), ...reps(back, HINGE, 3)])))).toEqual(['leanback']);
  });
  const FLOOR: Pose = { shin: 12, thigh: 62, lean: 58 };
  it('Kreuzheben vom Boden', () => {
    const r = run('deadlift', side([...path(STAND, FLOOR, 10), ...hold(FLOOR, 5), ...reps(FLOOR, STAND, 4, { down: 14, up: 14 })]));
    expect(r.reps).toHaveLength(4);
    expect(ids(r)).toEqual([]);
  });
  it('Hüfte schießt hoch, oben nicht gestreckt', () => {
    const shoot: Pose = { shin: 2, thigh: 20, lean: 82 };
    const end: Pose = { thigh: 12, lean: 24 };
    const one = [...path(FLOOR, shoot, 6), ...path(shoot, end, 9), ...hold(end, 2), ...path(end, FLOOR, 12), ...hold(FLOOR, 4)];
    expect(ids(run('deadlift', side([...hold(FLOOR, 5), ...one, ...one, ...one])))).toEqual(['hipsfirst', 'lockout']);
  });
  it('Swing in echtem Tempo (1,5 s), sauber und als Kniebeuge', () => {
    const up: Pose = { arm: 80 };
    const down: Pose = { shin: 5, thigh: 42, lean: 62, arm: 20 };
    const f = side([...hold(STAND, 6), ...reps(up, down, 8, { down: 7, up: 7, pause: 1 })]);
    const r = run('kb_swing', f);
    expect(r.reps.length).toBeGreaterThanOrEqual(7);
    expect(ids(r)).toEqual([]);
    const squatty: Pose = { shin: 32, thigh: 80, lean: 35, arm: 20 };
    const high: Pose = { arm: 150 };
    expect(ids(run('kb_swing', side([...hold(STAND, 6), ...reps(high, squatty, 6, { down: 7, up: 7, pause: 1 })])))).toEqual(['height', 'squatty']);
  });
});

describe('Oberkörper', () => {
  const RACK: Pose = { arm: 30, elbow: 45 };
  const TOP: Pose = { arm: 172, elbow: 172 };
  it('Drücken', () => {
    const r = run('kb_press', side([...hold(RACK, 6), ...reps(RACK, TOP, 4)]));
    expect(r.reps).toHaveLength(4);
    expect(ids(r)).toEqual([]);
    expect(ids(run('kb_press', side([...hold(RACK, 6), ...reps(RACK, { ...TOP, elbow: 138, lean: -24 }, 3)])))).toEqual(['leanback', 'lockout']);
  });
  it('Drücken von vorn: eine Seite hängt nach', () => {
    const f = (r: number) => clip([...Array(5).fill(0), ...Array.from({ length: 90 }, (_, i) => (1 - Math.cos((i / 30) * 2 * Math.PI)) / 2), 0, 0].map((d) => frontFrame({ lift: 40 + 130 * d, elbowL: 50 + 120 * d, elbowR: 50 + r * d })));
    expect(ids(run('kb_double_press', f(120)))).toEqual([]);
    expect(ids(run('kb_double_press', f(60)))).toContain('uneven');
  });
  it('Liegestütz: sauber, durchhängend, zu flach', () => {
    const low: Pose = { shin: 86, thigh: -86, lean: 86, arm: 20, elbow: 80 };
    const f = (top: Pose, bottom: Pose) => side([...hold(top, 6), ...reps(top, bottom, 4)]);
    expect(ids(run('push_up', f(PLANK_TOP, low)))).toEqual([]);
    expect(ids(run('push_up', f(PLANK_TOP, { ...low, shin: 74, thigh: -108, lean: 66 })))).toContain('sag');
    expect(ids(run('push_up', f(PLANK_TOP, { ...PLANK_TOP, elbow: 122 })))).toEqual(['depth']);
  });
  const BENT: Pose = { shin: 5, thigh: 25, lean: 58, arm: 58, elbow: 168 };
  it('Rudern: ruhig und mit Schwung', () => {
    const pull: Pose = { ...BENT, arm: -15, elbow: 80 };
    expect(ids(run('bb_row', side([...hold(BENT, 6), ...reps(BENT, pull, 4)])))).toEqual([]);
    expect(ids(run('bb_row', side([...hold(BENT, 6), ...reps(BENT, { ...pull, lean: 34 }, 4)])))).toEqual(['momentum']);
  });
  it('Curl: sauber und mit wanderndem Ellenbogen', () => {
    const low: Pose = { elbow: 165 };
    expect(ids(run('db_curl', side([...hold(low, 6), ...reps(low, { arm: 10, elbow: 45 }, 4)])))).toEqual([]);
    expect(ids(run('db_curl', side([...hold(low, 6), ...reps(low, { arm: 48, elbow: 45, lean: -20 }, 4)])))).toEqual(['elbow', 'momentum']);
  });
});

describe('verständliche Absagen', () => {
  const reason = (id: string, f: PoseFrames) => {
    const o = analyzeForm(f, profileFor(id)!);
    return o.ok ? 'ok' : o.title;
  };
  it('niemand im Bild, falsche Kameraseite, keine Bewegung', () => {
    expect(reason('bw_squat', clip(Array.from({ length: 30 }, () => new Array<number>(99).fill(0))))).toBe('Niemand erkannt');
    expect(reason('romanian_deadlift', clip(Array.from({ length: 40 }, () => frontFrame({}))))).toBe('Bitte von der Seite filmen');
    expect(reason('bw_squat', side(hold(STAND, 60)))).toBe('Keine Wiederholung erkannt');
    expect(reason('bw_squat', { times: [], points: [], width: 1, height: 1 })).toBe('Niemand erkannt');
  });
  it('kurz verdeckte Bilder stören nicht', () => {
    const f = side([...hold(STAND, 6), ...reps(STAND, SQUAT, 4)]);
    for (const frame of [12, 13, 40, 41, 75]) for (let i = 0; i < 33; i++) f.points[frame * 99 + i * 3 + 2] = 0.1;
    expect(run('kb_goblet_squat', f).reps).toHaveLength(4);
  });
});

describe('Bericht', () => {
  it('Fazit, Standbilder und Wiederholungstext', () => {
    const good = run('kb_goblet_squat', side([...hold(STAND, 6), ...reps(STAND, SQUAT, 3)]));
    expect(summary(good).title).toBe('Keine Auffälligkeiten');
    expect(keyMoments(good)).toEqual([{ atMs: good.reps[1].workMs, finding: null }]);
    const half: Pose = { shin: 22, thigh: 50, lean: 25 };
    const mixed = run('kb_goblet_squat', side([...hold(STAND, 6), ...reps(STAND, SQUAT, 1), ...reps(STAND, half, 2)]));
    expect(cleanReps(mixed)).toBe(1);
    expect(summary(mixed)).toEqual({ title: 'Achte zuerst auf: Nicht tief genug', text: '1 von 3 Wiederholungen ohne Auffälligkeit.' });
    expect(repsText(mixed.findings[0], 3)).toBe('bei Wiederholung 2 und 3');
    expect(repsText({ ...mixed.findings[0], reps: [1, 2, 3] }, 3)).toBe('in allen 3 Wiederholungen');
    expect(keyMoments(mixed)[0].finding).toBe('depth');
  });
});
