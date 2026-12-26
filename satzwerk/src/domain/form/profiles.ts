/**
 * Regeln je Übungsart. Grenzwerte sind bewusst großzügig: lieber einen kleinen Fehler übersehen
 * als eine gute Wiederholung bemängeln. Was die Kamera nicht sehen kann (z. B. Rundrücken), wird nicht bewertet.
 */
import { isNum, type Metrics } from './pose';
import type { Rep } from './reps';

export type ProfileKey = 'squat' | 'lunge' | 'deadlift' | 'hinge' | 'swing' | 'press' | 'pushup' | 'row' | 'curl' | 'pullup' | 'bridge';
export type CheckView = 'side' | 'front';
type Hit = { value: number; at: number };

export type Check = {
  id: string;
  /** Aus welcher Kameraseite prüfbar. */
  views: CheckView[];
  major?: boolean;
  /** Kurzer Befund, z. B. „Nicht tief genug“. */
  title: string;
  /** Was stimmt, wenn der Punkt nicht auffällt. */
  good: string;
  /** Korrektur in einem Satz. */
  fix: string;
  /** Ist ein hoher oder ein niedriger Wert auffällig? */
  dir: 'high' | 'low';
  /** Auffälliger Wert oder null, wenn die Wiederholung in Ordnung ist. */
  test: (m: Metrics, r: Rep) => Hit | null;
  /** Nicht messbar (Körperteil verdeckt) → die Prüfung wird weder als gut noch als schlecht gewertet. */
  needs: (m: Metrics, r: Rep) => number;
};

export type Profile = {
  key: ProfileKey;
  label: string;
  views: CheckView[];
  /** So stellt man das Handy auf. */
  camera: string;
  armDriven?: boolean;
  /** Füße bleiben an einem Ort (zum Aussortieren von Wegen zum Handy). */
  feetFixed: boolean;
  signal: (m: Metrics) => number[];
  work: 'min' | 'max';
  minAmplitude: number;
  checks: Check[];
};

type Series = (m: Metrics) => number[];
type Moment = 'start' | 'work' | 'end' | 'settle';

const range = (s: number[], a: number, b: number) => {
  const v = s.slice(a, b + 1).filter(isNum);
  return v.length ? Math.max(...v) - Math.min(...v) : NaN;
};
const extreme = (s: number[], a: number, b: number, max: boolean): Hit => {
  let at = -1;
  for (let i = a; i <= b; i++) if (isNum(s[i]) && (at < 0 || (max ? s[i] > s[at] : s[i] < s[at]))) at = i;
  return at < 0 ? { value: NaN, at: a } : { value: s[at], at };
};

type Text = Pick<Check, 'id' | 'title' | 'good' | 'fix' | 'major' | 'views'>;

/** Prüfung aus einer Messung: auffällig, wenn der Wert über bzw. unter der Grenze liegt. */
const rule = (text: Text, measure: (m: Metrics, r: Rep) => Hit, limit: { above?: number; below?: number }): Check => ({
  ...text,
  dir: limit.above !== undefined ? 'high' : 'low',
  needs: (m, r) => measure(m, r).value,
  test: (m, r) => {
    const h = measure(m, r);
    return (limit.above !== undefined && h.value > limit.above) || (limit.below !== undefined && h.value < limit.below) ? h : null;
  },
});
const at = (s: Series, when: Moment) => (m: Metrics, r: Rep): Hit => ({ value: s(m)[r[when]], at: r[when] });
/** Umkehrpunkt der Bewegung selbst, unabhängig vom Taktgeber (z. B. größte Streckung am Ende). */
const peak = (s: Series, from: Moment, to: Moment, max: boolean) => (m: Metrics, r: Rep) => extreme(s(m), r[from], r[to], max);

const SIDE: CheckView[] = ['side'];
const FRONT: CheckView[] = ['front'];

const depth = rule(
  { id: 'depth', views: SIDE, title: 'Nicht tief genug', good: 'Gute Tiefe', fix: 'Geh tiefer, bis die Oberschenkel etwa waagerecht sind. Hilft das nicht, nimm weniger Gewicht oder stell die Fersen leicht erhöht.' },
  at((m) => m.hipOverKnee, 'work'),
  { above: 0.25 },
);
const squatLean = (max: number) =>
  rule(
    { id: 'lean', views: SIDE, major: true, title: 'Oberkörper kippt weit nach vorn', good: 'Oberkörper stabil', fix: 'Brust oben lassen, Bauch fest anspannen und die Knie nach vorn wandern lassen statt nur die Hüfte nach hinten.' },
    at((m) => m.lean, 'work'),
    { above: max },
  );
const heels = rule(
  { id: 'heels', views: SIDE, title: 'Fersen heben ab', good: 'Fersen bleiben am Boden', fix: 'Druck auf den ganzen Fuß, vor allem die Ferse. Steh etwas breiter oder leg flache Scheiben unter die Fersen.' },
  (m, r) => ({ value: m.heel[r.work] - m.heel[r.start], at: r.work }),
  { above: 0.12 },
);
const knees = rule(
  { id: 'knees', views: FRONT, major: true, title: 'Knie fallen nach innen', good: 'Knie bleiben über den Füßen', fix: 'Drück die Knie aktiv nach außen, in Richtung der kleinen Zehen. Ein Band über den Knien hilft beim Üben.' },
  // Nur solange das Gewicht unten ist; im Stand sagt der Abstand nichts aus.
  (m, r) => extreme(m.kneeGap, r.work, r.work + Math.round((r.end - r.work) * 0.6), false),
  { below: 0.8 },
);
const shift = rule(
  { id: 'shift', views: FRONT, title: 'Hüfte weicht zur Seite aus', good: 'Gewicht gleichmäßig verteilt', fix: 'Belaste beide Füße gleich. Übe mit weniger Gewicht und einer kurzen Pause unten.' },
  (m, r) => ({ value: Math.abs(m.shift[r.work] - m.shift[r.start]), at: r.work }),
  { above: 0.18 },
);
const fastDown = (sec: number) =>
  rule(
    { id: 'tempo', views: ['side', 'front'], title: 'Sehr schnell abgelassen', good: 'Kontrolliertes Tempo', fix: 'Lass dir für den Weg nach unten etwa 2 Sekunden Zeit.' },
    (m, r) => ({ value: (m.times[r.work] - m.times[r.start]) / 1000, at: r.work }),
    { below: sec },
  );
const lockHip = (when: 'work' | 'end') =>
  rule(
    { id: 'lockout', views: SIDE, title: 'Hüfte oben nicht gestreckt', good: 'Hüfte oben ganz gestreckt', fix: 'Spann oben das Gesäß fest an, bis Schulter, Hüfte und Knie eine Linie bilden.' },
    when === 'work' ? at((m) => m.hip, 'work') : peak((m) => m.hip, 'work', 'end', true),
    { below: 155 },
  );
const leanBack = (from: Moment, to: Moment, deg: number) =>
  rule(
    { id: 'leanback', views: SIDE, major: true, title: 'Oben ins Hohlkreuz gelehnt', good: 'Oben aufrecht, kein Zurücklehnen', fix: 'Rippen nach unten, Bauch und Gesäß anspannen. Oben gerade stehen, nicht nach hinten lehnen.' },
    peak((m) => m.lean, from, to, false),
    { below: -deg },
  );
const swinging = (deg: number) =>
  rule(
    { id: 'momentum', views: SIDE, title: 'Schwung aus dem Rücken', good: 'Oberkörper ruhig', fix: 'Halte den Oberkörper still. Klappt das nicht, ist das Gewicht zu schwer.' },
    (m, r) => ({ value: range(m.lean, r.start, r.end), at: r.work }),
    { above: deg },
  );

const squat = (lean: number): Omit<Profile, 'key' | 'label'> => ({
  views: ['side', 'front'],
  camera: 'Seitlich filmen für Tiefe, Oberkörper und Fersen. Von vorn filmen für die Knie.',
  feetFixed: true,
  signal: (m) => m.hipHeight,
  work: 'min',
  minAmplitude: 18,
  checks: [depth, squatLean(lean), heels, knees, shift, fastDown(0.6)],
});

export const PROFILES: Record<ProfileKey, Profile> = {
  squat: { key: 'squat', label: 'Kniebeuge', ...squat(52) },
  lunge: {
    key: 'lunge',
    label: 'Ausfallschritt',
    views: SIDE,
    camera: 'Genau von der Seite filmen, ganzer Körper im Bild.',
    feetFixed: false,
    signal: (m) => m.hipHeight,
    work: 'min',
    minAmplitude: 14,
    checks: [
      rule(
        { id: 'depth', views: SIDE, title: 'Nicht tief genug', good: 'Gute Tiefe', fix: 'Senk das hintere Knie, bis es knapp über dem Boden ist.' },
        at((m) => m.kneeMin, 'work'),
        { above: 112 },
      ),
      rule(
        { id: 'lean', views: SIDE, title: 'Oberkörper kippt nach vorn', good: 'Oberkörper aufrecht', fix: 'Blick nach vorn, Brust hoch und das Gewicht über dem vorderen Fuß halten.' },
        at((m) => m.lean, 'work'),
        { above: 35 },
      ),
      fastDown(0.5),
    ],
  },
  deadlift: {
    key: 'deadlift',
    label: 'Kreuzheben',
    views: SIDE,
    camera: 'Genau von der Seite filmen, Kamera etwa auf Hüfthöhe.',
    feetFixed: true,
    signal: (m) => m.hip,
    work: 'max',
    minAmplitude: 35,
    checks: [
      rule(
        { id: 'hipsfirst', views: SIDE, major: true, title: 'Hüfte schießt zuerst hoch', good: 'Hüfte und Schultern steigen gemeinsam', fix: 'Schieb den Boden mit den Beinen weg und nimm die Brust von Anfang an mit hoch.' },
        (m, r) => {
          const i = r.start + Math.round((r.work - r.start) * 0.4);
          const h = extreme(m.lean, r.start, i, true);
          return { value: h.value - m.lean[r.start], at: h.at };
        },
        { above: 14 },
      ),
      rule(
        { id: 'squatty', views: SIDE, title: 'Hüfte startet zu tief', good: 'Gute Startposition', fix: 'Beginn mit der Hüfte höher als die Knie. Kreuzheben ist ein Hüftbeugen, keine Kniebeuge.' },
        at((m) => m.hipOverKnee, 'start'),
        { below: 0.02 },
      ),
      lockHip('work'),
      leanBack('start', 'end', 14),
    ],
  },
  hinge: {
    key: 'hinge',
    label: 'Hüftbeuge',
    views: SIDE,
    camera: 'Genau von der Seite filmen, Kamera etwa auf Hüfthöhe.',
    feetFixed: true,
    signal: (m) => m.hip,
    work: 'min',
    minAmplitude: 35,
    checks: [
      rule(
        { id: 'squatty', views: SIDE, title: 'Knie beugen zu stark', good: 'Bewegung kommt aus der Hüfte', fix: 'Knie nur leicht beugen und so lassen. Schieb die Hüfte nach hinten, als wolltest du eine Tür zudrücken.' },
        at((m) => m.knee, 'work'),
        { below: 120 },
      ),
      rule(
        { id: 'depth', views: SIDE, title: 'Kurzer Bewegungsweg', good: 'Voller Bewegungsweg', fix: 'Schieb die Hüfte weiter nach hinten, bis du eine deutliche Dehnung hinten im Oberschenkel spürst.' },
        at((m) => m.lean, 'work'),
        { below: 40 },
      ),
      lockHip('end'),
      leanBack('work', 'settle', 14),
      fastDown(0.7),
    ],
  },
  swing: {
    key: 'swing',
    label: 'Swing',
    views: SIDE,
    camera: 'Genau von der Seite filmen, mit Platz nach vorn für die Kugel.',
    feetFixed: true,
    signal: (m) => m.hip,
    work: 'min',
    minAmplitude: 40,
    checks: [
      rule(
        { id: 'squatty', views: SIDE, title: 'Eher Kniebeuge als Swing', good: 'Kraft kommt aus der Hüfte', fix: 'Schieb die Hüfte nach hinten statt nach unten. Die Knie beugen nur leicht, die Kugel bleibt hoch zwischen den Beinen.' },
        at((m) => m.knee, 'work'),
        { below: 105 },
      ),
      lockHip('end'),
      leanBack('work', 'settle', 14),
      rule(
        { id: 'height', views: SIDE, title: 'Kugel zu hoch', good: 'Kugel bleibt auf Brusthöhe', fix: 'Lass die Kugel nur bis Brust- oder Schulterhöhe schweben. Die Arme ziehen nicht, sie halten nur.' },
        peak((m) => m.wristOverShoulder, 'work', 'end', true),
        { above: 0.4 },
      ),
    ],
  },
  press: {
    key: 'press',
    label: 'Überkopfdrücken',
    views: ['side', 'front'],
    camera: 'Seitlich filmen für den Rücken, von vorn für gleichmäßige Arme. Arme oben müssen im Bild bleiben.',
    armDriven: true,
    feetFixed: true,
    signal: (m) => m.elbow,
    work: 'max',
    minAmplitude: 45,
    checks: [
      leanBack('start', 'end', 16),
      rule(
        { id: 'lockout', views: ['side', 'front'], title: 'Arme oben nicht gestreckt', good: 'Arme oben gestreckt', fix: 'Drück ganz durch, bis der Arm gestreckt neben dem Ohr steht.' },
        at((m) => m.elbow, 'work'),
        { below: 152 },
      ),
      rule(
        { id: 'uneven', views: FRONT, title: 'Eine Seite hängt nach', good: 'Beide Arme gleichmäßig', fix: 'Drück beide Seiten gleichzeitig. Bleibt eine Seite zurück, trainiere sie einzeln mit weniger Gewicht.' },
        at((m) => m.wristDiff, 'work'),
        { above: 0.22 },
      ),
    ],
  },
  pushup: {
    key: 'pushup',
    label: 'Liegestütz',
    views: SIDE,
    camera: 'Genau von der Seite filmen, Handy nah am Boden, Kopf bis Füße im Bild.',
    armDriven: true,
    feetFixed: false,
    signal: (m) => m.elbow,
    work: 'min',
    minAmplitude: 35,
    checks: [
      rule(
        { id: 'sag', views: SIDE, major: true, title: 'Hüfte hängt durch', good: 'Körper bleibt gerade', fix: 'Spann Bauch und Gesäß an, als wärst du ein Brett. Zur Not die Hände erhöht aufstützen.' },
        peak((m) => m.sag, 'start', 'end', true),
        { above: 0.2 },
      ),
      rule(
        { id: 'pike', views: SIDE, title: 'Po zu hoch', good: 'Hüfte auf einer Linie', fix: 'Senk die Hüfte, bis Schulter, Hüfte und Ferse eine gerade Linie bilden.' },
        at((m) => m.sag, 'work'),
        { below: -0.28 },
      ),
      rule(
        { id: 'depth', views: SIDE, title: 'Nicht tief genug', good: 'Gute Tiefe', fix: 'Geh runter, bis die Ellenbogen mindestens im rechten Winkel sind.' },
        at((m) => m.elbow, 'work'),
        { above: 105 },
      ),
      rule(
        { id: 'lockout', views: SIDE, title: 'Oben nicht ganz gestreckt', good: 'Arme oben gestreckt', fix: 'Drück dich oben ganz raus, bevor du wieder runtergehst.' },
        peak((m) => m.elbow, 'work', 'end', true),
        { below: 145 },
      ),
    ],
  },
  row: {
    key: 'row',
    label: 'Vorgebeugtes Rudern',
    views: SIDE,
    camera: 'Von der Seite filmen, auf der Seite des arbeitenden Arms.',
    armDriven: true,
    feetFixed: true,
    signal: (m) => m.elbow,
    work: 'min',
    minAmplitude: 35,
    checks: [
      swinging(18),
      rule(
        { id: 'upright', views: SIDE, title: 'Oberkörper zu aufrecht', good: 'Oberkörper gut vorgebeugt', fix: 'Beug dich weiter aus der Hüfte vor, etwa 45 Grad oder mehr.' },
        at((m) => m.lean, 'work'),
        { below: 30 },
      ),
      rule(
        { id: 'range', views: SIDE, title: 'Nicht weit genug gezogen', good: 'Voll durchgezogen', fix: 'Zieh den Ellenbogen am Körper vorbei nach hinten, bis das Gewicht an den Rippen ist.' },
        at((m) => m.elbow, 'work'),
        { above: 108 },
      ),
    ],
  },
  curl: {
    key: 'curl',
    label: 'Bizepscurl',
    views: SIDE,
    camera: 'Von der Seite filmen, von der Hüfte bis zum Kopf im Bild.',
    armDriven: true,
    feetFixed: true,
    signal: (m) => m.elbow,
    work: 'min',
    minAmplitude: 45,
    checks: [
      swinging(14),
      rule(
        { id: 'elbow', views: SIDE, title: 'Ellenbogen wandert nach vorn', good: 'Ellenbogen bleibt am Körper', fix: 'Halte den Oberarm senkrecht am Körper. Nur der Unterarm bewegt sich.' },
        (m, r) => ({ value: m.arm[r.work] - m.arm[r.start], at: r.work }),
        { above: 32 },
      ),
      rule(
        { id: 'extension', views: SIDE, title: 'Unten nicht gestreckt', good: 'Volle Bewegung', fix: 'Lass das Gewicht unten ganz ab, bis der Arm fast gestreckt ist.' },
        peak((m) => m.elbow, 'work', 'end', true),
        { below: 140 },
      ),
    ],
  },
  pullup: {
    key: 'pullup',
    label: 'Klimmzug',
    views: ['side', 'front'],
    camera: 'Von vorn oder hinten filmen, Hände an der Stange und Hüfte im Bild. Seitlich, um Schwung zu erkennen.',
    armDriven: true,
    feetFixed: false,
    signal: (m) => m.elbow,
    work: 'min',
    minAmplitude: 45,
    checks: [
      rule(
        { id: 'chin', views: ['side', 'front'], title: 'Kinn nicht über der Stange', good: 'Kinn über der Stange', fix: 'Zieh die Ellenbogen nach unten in Richtung Hosentaschen. Ein Band hilft für den vollen Weg.' },
        peak((m) => m.noseOverWrist, 'start', 'end', true),
        { below: 0 },
      ),
      rule(
        { id: 'hang', views: ['side', 'front'], title: 'Unten nicht ausgehangen', good: 'Unten ganz gestreckt', fix: 'Lass dich unten kontrolliert ab, bis die Arme fast gestreckt sind.' },
        peak((m) => m.elbow, 'work', 'end', true),
        { below: 142 },
      ),
      rule(
        { id: 'kip', views: SIDE, title: 'Viel Schwung', good: 'Körper ruhig', fix: 'Überkreuz die Füße, spann den Bauch an und beginn jede Wiederholung aus dem ruhigen Hang.' },
        (m, r) => ({ value: range(m.hipX, r.start, r.end), at: r.work }),
        { above: 0.55 },
      ),
    ],
  },
  bridge: {
    key: 'bridge',
    label: 'Hip Thrust',
    views: SIDE,
    camera: 'Genau von der Seite filmen, Handy auf Hüfthöhe.',
    feetFixed: true,
    signal: (m) => m.hip,
    work: 'max',
    minAmplitude: 22,
    checks: [lockHip('work')],
  },
};

const IDS: Record<ProfileKey, string[]> = {
  squat: ['back_squat', 'front_squat', 'box_squat', 'db_goblet_squat', 'bw_squat', 'band_squat', 'smith_squat', 'kb_goblet_squat', 'kb_front_squat', 'kb_double_front_squat', 'kb_sumo_squat'],
  lunge: ['db_lunge', 'bb_lunge', 'bulgarian_split_squat', 'kb_reverse_lunge', 'kb_forward_lunge', 'kb_split_squat'],
  deadlift: ['deadlift', 'sumo_deadlift', 'trap_bar_deadlift', 'kb_deadlift', 'kb_suitcase_deadlift'],
  hinge: ['romanian_deadlift', 'db_romanian_deadlift', 'kb_romanian_deadlift', 'good_morning', 'kb_good_morning'],
  swing: ['kb_swing', 'kb_one_arm_swing', 'kb_hand_to_hand_swing', 'kb_double_swing', 'kb_american_swing'],
  press: ['ohp', 'kb_press', 'kb_double_press'],
  pushup: ['push_up', 'incline_push_up', 'decline_push_up', 'diamond_push_up', 'kb_push_up'],
  row: ['bb_row', 'pendlay_row', 'db_row', 't_bar_row', 'kb_row', 'kb_gorilla_row'],
  curl: ['bb_curl', 'ez_curl', 'db_curl', 'hammer_curl', 'kb_curl', 'kb_hammer_curl', 'reverse_curl'],
  pullup: ['pull_up', 'chin_up', 'neutral_pull_up', 'assisted_pull_up', 'band_pull_up'],
  bridge: ['hip_thrust', 'glute_bridge', 'kb_hip_thrust'],
};
export const PROFILE_BY_EXERCISE = new Map(Object.entries(IDS).flatMap(([k, ids]) => ids.map((id) => [id, k as ProfileKey] as const)));

/** Prüfungen, die bei einzelnen Varianten nicht passen. */
const SKIP: Record<string, string[]> = {
  kb_american_swing: ['height'],
  kb_press: ['uneven'],
  box_squat: ['tempo'],
  sumo_deadlift: ['squatty'],
  trap_bar_deadlift: ['squatty'],
};

/** Profil einer Übung; bei eigenen Übungen wählt man die Art selbst (`fallback`). */
export function profileFor(exerciseId: string, fallback?: ProfileKey): Profile | null {
  const key = PROFILE_BY_EXERCISE.get(exerciseId) ?? fallback;
  if (!key) return null;
  const base = PROFILES[key];
  const withLean = exerciseId === 'back_squat' || exerciseId === 'box_squat' ? { ...base, ...squat(60) } : base;
  const skip = SKIP[exerciseId] ?? [];
  return { ...withLean, checks: withLean.checks.filter((c) => !skip.includes(c.id)) };
}
