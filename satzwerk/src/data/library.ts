/**
 * Fertige Blöcke, Workouts und Pläne. IDs sind stabil (nur hinzufügen).
 * Gewichte stehen bewusst nicht drin: Die App trägt das zuletzt benutzte ein, die Notiz gibt die Richtung vor.
 */
import type { LibraryBlock, LibraryProgram, LibraryWorkout } from '@/domain/library';

const guided = { mode: 'guided' } as const;
const interval = (work: number, rest: number) => ({ mode: 'interval', work, rest }) as const;
const emom = (minutes: number) => ({ mode: 'emom', minutes }) as const;
const amrap = (minutes: number) => ({ mode: 'amrap', minutes }) as const;
const forTime = (capMinutes: number | null = null) => ({ mode: 'fortime', capMinutes }) as const;

export const WARMUPS: LibraryBlock[] = [
  {
    id: 'wu_full', name: 'Ganzkörper kurz', kind: 'warmup', minutes: 5, level: 1, timer: guided, rounds: 1,
    description: 'Passt vor jedes Training: Puls hoch, Hüfte, Brustwirbelsäule und Schultern beweglich machen.',
    entries: [['jumping_jacks', 45], ['cat_cow', 8], ['worlds_greatest_stretch', 4], ['bw_squat', 12], ['inchworm', 5], ['arm_circles', 15]],
  },
  {
    id: 'wu_lower', name: 'Beine & Hüfte', kind: 'warmup', minutes: 7, level: 1, timer: guided, rounds: 1,
    description: 'Vor Kniebeugen, Ausfallschritten und Kreuzheben. Danach noch leichte Aufwärmsätze der ersten Übung.',
    entries: [['high_knees', 40], ['ankle_rock', 10], ['leg_swings', 12], ['hip_circles', 8], ['glute_bridge', 15], ['deep_squat_hold', 40], ['bw_lunge', 6]],
  },
  {
    id: 'wu_push', name: 'Drücken (Brust & Schultern)', kind: 'warmup', minutes: 5, level: 1, timer: guided, rounds: 1,
    description: 'Vor Bankdrücken, Schulterdrücken und Liegestützen.',
    entries: [['jumping_jacks', 45], ['arm_circles', 15], ['thoracic_rotation', 8], ['scap_push_up', 12], ['inchworm', 5], ['incline_push_up', 10]],
  },
  {
    id: 'wu_pull', name: 'Ziehen (Rücken)', kind: 'warmup', minutes: 5, level: 1, timer: guided, rounds: 1,
    description: 'Vor Rudern und Klimmzügen. Der tote Hang darf ruhig in zwei Teilen kommen.',
    entries: [['jumping_jacks', 45], ['cat_cow', 10], ['thoracic_rotation', 8], ['scap_push_up', 12], ['bird_dog', 6], ['dead_hang', 20]],
  },
  {
    id: 'wu_band', name: 'Schultern mit Band', kind: 'warmup', minutes: 5, level: 1, timer: guided, rounds: 2,
    description: 'Zwei ruhige Runden, die Schultern und oberen Rücken vor Drück- und Zugtagen wecken.',
    entries: [['band_pull_apart', 15], ['band_dislocate', 10], ['scap_push_up', 10], ['band_row', 12]],
  },
  {
    id: 'wu_kb', name: 'Kettlebell-Vorbereitung', kind: 'warmup', minutes: 7, level: 1, timer: guided, rounds: 1,
    description: 'Hüftbeuge, Hocke und Schultern – alles, was Swings, Cleans und Press brauchen. Leichte Glocke nehmen.',
    entries: [['cat_cow', 8], ['hip_hinge_drill', 12], ['kb_prying_goblet_squat', 6, 'leicht'], ['kb_halo', 8, 'leicht, Richtung wechseln'], ['kb_around_the_world', 10, 'leicht'], ['glute_bridge', 12], ['kb_deadlift', 8, 'Arbeitsgewicht'], ['kb_dead_swing', 6, 'mittel']],
  },
  {
    id: 'wu_kb_flow', name: 'Kettlebell schwungvoll', kind: 'warmup', minutes: 6, level: 2, timer: interval(30, 15), rounds: 2,
    description: 'Zwei Runden mit leichter Glocke, die Uhr gibt den Takt vor. Gut vor Ballistik und Komplexen.',
    entries: [['kb_halo', undefined, 'leicht'], ['kb_goblet_squat', undefined, 'leicht'], ['kb_figure_eight', undefined, 'leicht'], ['kb_swing', undefined, 'leicht']],
  },
  {
    id: 'wu_row', name: 'Einrudern', kind: 'warmup', minutes: 8, level: 1, timer: guided, rounds: 1,
    description: 'Locker anrudern, Hüfte öffnen und mit etwas mehr Druck enden. Vor Ruder-Intervallen und Tests.',
    entries: [['rowing_machine', '180s', 'locker, Schlagzahl 18–20'], ['hip_hinge_drill', 12], ['deep_squat_hold', 30], ['cat_cow', 8], ['rowing_machine', '120s', 'zügiger, Schlagzahl 22–24']],
  },
  {
    id: 'wu_run', name: 'Lauf-ABC', kind: 'warmup', minutes: 6, level: 1, timer: guided, rounds: 1,
    description: 'Vor Läufen und Intervallen: Sprunggelenke, Hüfte und ein paar schnelle Schritte.',
    entries: [['ankle_rock', 10], ['leg_swings', 12], ['bw_lunge', 6], ['glute_bridge', 12], ['high_knees', 30], ['skater_jump', 12], ['high_knees', 30]],
  },
];

export const FINISHERS: LibraryBlock[] = [
  {
    id: 'fi_kb_tabata', name: 'Swing-Tabata', kind: 'finisher', minutes: 4, level: 2, timer: interval(20, 10), rounds: 8,
    description: 'Acht Mal 20 Sekunden Swings, 10 Sekunden Pause. Sauber bleiben – lieber eine leichtere Glocke.',
    entries: [['kb_swing', undefined, 'mittel']],
  },
  {
    id: 'fi_kb_swing_push', name: 'Swings & Liegestütze', kind: 'finisher', minutes: 10, level: 2, timer: emom(10), rounds: 5,
    description: 'Jede Minute im Wechsel. Der Rest der Minute ist Pause.',
    entries: [['kb_swing', 15, 'mittel bis schwer'], ['push_up', 10]],
  },
  {
    id: 'fi_kb_ladder', name: 'Kettlebell-Dreier', kind: 'finisher', minutes: 8, level: 2, timer: amrap(8), rounds: 1,
    description: 'So viele Runden wie möglich mit einer Glocke, ohne Hast bei der Technik.',
    entries: [['kb_swing', 12, 'mittel'], ['kb_goblet_squat', 8], ['kb_high_pull', 5]],
  },
  {
    id: 'fi_kb_complex', name: 'Kettlebell-Komplex', kind: 'finisher', minutes: 10, level: 3, timer: forTime(12), rounds: 4,
    description: 'Vier Runden auf Zeit. Die Glocke möglichst innerhalb einer Runde nicht abstellen.',
    entries: [['kb_clean', 5, 'mittel'], ['kb_press', 5], ['kb_front_squat', 5], ['kb_one_arm_swing', 8]],
  },
  {
    id: 'fi_kb_carry', name: 'Tragen bis zum Schluss', kind: 'finisher', minutes: 6, level: 1, timer: interval(40, 20), rounds: 2,
    description: 'Griff und Rumpf: aufrecht gehen, ruhig atmen. Bei Suitcase und Rack zur Halbzeit die Seite wechseln.',
    entries: [['kb_farmers_carry', undefined, 'schwer'], ['kb_suitcase_carry', undefined, 'mittel'], ['kb_rack_carry', undefined, 'mittel']],
  },
  {
    id: 'fi_kb_snatch', name: 'Fünf-Minuten-Snatch', kind: 'finisher', minutes: 5, level: 3, timer: emom(5), rounds: 5,
    description: 'Jede Minute 8 Snatches je Seite – die Kurzform des klassischen Snatch-Tests.',
    entries: [['kb_snatch', 8, 'leicht bis mittel']],
  },
  {
    id: 'fi_row_sprint', name: 'Ruder-Sprints', kind: 'finisher', minutes: 8, level: 2, timer: interval(30, 60), rounds: 5,
    description: 'Fünf Mal 30 Sekunden alles geben, dazwischen eine Minute locker weiterrudern.',
    entries: [['rowing_machine', undefined, 'Schlagzahl 28–32']],
  },
  {
    id: 'fi_row_burpee', name: 'Rudern & Burpees', kind: 'finisher', minutes: 10, level: 3, timer: forTime(12), rounds: 4,
    description: 'Vier Runden auf Zeit. Beim Rudern gleichmäßig, bei den Burpees nicht hetzen.',
    entries: [['rowing_machine', '250m'], ['burpee', 8]],
  },
  {
    id: 'fi_row_kb', name: 'Rudern & Swings', kind: 'finisher', minutes: 10, level: 2, timer: amrap(10), rounds: 1,
    description: 'Hüfte, Beine und Ausdauer in einem: so viele Runden wie möglich.',
    entries: [['rowing_machine', '200m'], ['kb_swing', 15, 'mittel'], ['push_up', 8]],
  },
  {
    id: 'fi_bw_core', name: 'Rumpf-Zirkel', kind: 'finisher', minutes: 6, level: 1, timer: interval(30, 15), rounds: 2,
    description: 'Zwei Runden für Bauch und unteren Rücken, ohne Geräte.',
    entries: [['plank'], ['dead_bug'], ['side_plank', undefined, 'zur Halbzeit Seite wechseln'], ['mountain_climber']],
  },
  {
    id: 'fi_bw_core_hard', name: 'Bauch intensiv', kind: 'finisher', minutes: 8, level: 3, timer: interval(40, 20), rounds: 2,
    description: 'Lange Hebel, kurze Pausen. Der untere Rücken bleibt am Boden.',
    entries: [['hollow_hold'], ['v_up'], ['plank_shoulder_tap'], ['lying_leg_raise']],
  },
  {
    id: 'fi_bw_burn', name: 'Ohne Geräte: Vollgas', kind: 'finisher', minutes: 8, level: 2, timer: amrap(8), rounds: 1,
    description: 'Klassischer Körpergewicht-Zirkel. Zähle volle Runden mit.',
    entries: [['burpee', 5], ['push_up', 10], ['bw_squat', 15]],
  },
  {
    id: 'fi_bw_legs', name: 'Bein-Brenner', kind: 'finisher', minutes: 6, level: 2, timer: interval(30, 15), rounds: 2,
    description: 'Sprünge weich landen. Bei Knieproblemen Sprünge durch normale Kniebeugen ersetzen.',
    entries: [['jump_squat'], ['wall_sit'], ['skater_jump'], ['bw_lunge']],
  },
  {
    id: 'fi_push', name: 'Drück-Finisher', kind: 'finisher', minutes: 5, level: 2, timer: forTime(6), rounds: 3,
    description: 'Brust, Schultern und Trizeps leer machen. Liegestütze bei Bedarf erhöht.',
    entries: [['diamond_push_up', 8], ['pike_push_up', 8], ['push_up', 10]],
  },
  {
    id: 'fi_db_arms', name: 'Arm-Pump', kind: 'finisher', minutes: 8, level: 1, timer: interval(40, 20), rounds: 2,
    description: 'Kurzhanteln, zwei Runden für Bizeps, Trizeps und Schultern.',
    entries: [['db_curl', undefined, 'leicht'], ['db_overhead_extension', undefined, 'leicht'], ['hammer_curl', undefined, 'leicht'], ['db_lateral_raise', undefined, 'leicht']],
  },
  {
    id: 'fi_db_thruster', name: 'Thruster-EMOM', kind: 'finisher', minutes: 8, level: 3, timer: emom(8), rounds: 4,
    description: 'Acht Minuten im Wechsel, moderates Gewicht.',
    entries: [['db_thruster', 10, 'mittel'], ['mountain_climber', 30]],
  },
];

export const COOLDOWNS: LibraryBlock[] = [
  {
    id: 'cd_full', name: 'Ganzkörper dehnen', kind: 'cooldown', minutes: 7, level: 1, timer: guided, rounds: 1,
    description: 'Ruhig atmen, nie in den Schmerz dehnen.',
    entries: [['hip_flexor_stretch', 60], ['hamstring_stretch', 60], ['pigeon_stretch', 60], ['chest_stretch', 60], ['childs_pose', 45], ['lying_twist', 60], ['box_breathing', 64]],
  },
  {
    id: 'cd_lower', name: 'Beine & Hüfte dehnen', kind: 'cooldown', minutes: 5, level: 1, timer: guided, rounds: 1,
    description: 'Nach Kniebeugen, Läufen und Rudern.',
    entries: [['hip_flexor_stretch', 80], ['hamstring_stretch', 80], ['pigeon_stretch', 80], ['deep_squat_hold', 45]],
  },
  {
    id: 'cd_upper', name: 'Oberkörper dehnen', kind: 'cooldown', minutes: 4, level: 1, timer: guided, rounds: 1,
    description: 'Nach Drück- und Zugtagen.',
    entries: [['chest_stretch', 60], ['childs_pose', 60], ['cobra_stretch', 30], ['lying_twist', 60]],
  },
  {
    id: 'cd_breath', name: 'Runterkommen', kind: 'cooldown', minutes: 4, level: 1, timer: guided, rounds: 1,
    description: 'Kurz den Puls senken, bevor es weitergeht.',
    entries: [['childs_pose', 60], ['lying_twist', 60], ['box_breathing', 128]],
  },
];

const main = (name: string, timer: LibraryBlock['timer'], rounds: number, entries: LibraryBlock['entries']): LibraryBlock => ({
  id: 'main', name, kind: 'main', minutes: 0, level: 1, description: '', timer, rounds, entries,
});

export const LIBRARY_WORKOUTS: LibraryWorkout[] = [
  // ── Kettlebell ─────────────────────────────────────────
  {
    id: 'kb_start', name: 'Kettlebell Einstieg', minutes: 30, level: 1, warmup: 'wu_kb', cooldown: 'cd_breath',
    description: 'Die Grundbewegungen mit einer Glocke: heben, hocken, drücken, ziehen, schwingen.',
    parts: [
      { sets: 3, rest: 60, entries: [['kb_deadlift', 10, 'mittel']] },
      { sets: 3, rest: 60, entries: [['kb_goblet_squat', 8, 'leicht bis mittel']] },
      { sets: 3, rest: 60, entries: [['kb_row', 8], ['kb_press', 5, 'leicht']] },
      { sets: 5, rest: 45, entries: [['kb_swing', 10, 'mittel']] },
    ],
  },
  {
    id: 'kb_full_a', name: 'Kettlebell Ganzkörper A', minutes: 45, level: 2, warmup: 'wu_kb', finisher: 'fi_kb_swing_push',
    description: 'Kraft zuerst, dann zehn Minuten Kondition. Ergänzt sich mit Ganzkörper B.',
    parts: [
      { sets: 4, rest: 90, entries: [['kb_double_front_squat', 6, 'schwer']] },
      { sets: 4, rest: 75, entries: [['kb_press', 6, 'schwer'], ['kb_gorilla_row', 12, 'insgesamt, abwechselnd']] },
      { sets: 3, rest: 60, entries: [['kb_single_leg_deadlift', 8, 'mittel']] },
    ],
  },
  {
    id: 'kb_full_b', name: 'Kettlebell Ganzkörper B', minutes: 45, level: 2, warmup: 'wu_kb', finisher: 'fi_kb_carry',
    description: 'Hüftdominant mit Ausfallschritten und viel Rumpf.',
    parts: [
      { sets: 4, rest: 90, entries: [['kb_clean_and_press', 5, 'mittel bis schwer']] },
      { sets: 3, rest: 75, entries: [['kb_reverse_lunge', 8, 'mittel'], ['kb_renegade_row', 6, 'mittel']] },
      { sets: 5, rest: 60, entries: [['kb_one_arm_swing', 10, 'mittel']] },
      { sets: 3, rest: 45, entries: [['kb_dead_bug', 8, 'leicht']] },
    ],
  },
  {
    id: 'kb_swing_getup', name: 'Swings & Get-ups', minutes: 35, level: 2, warmup: 'wu_kb', cooldown: 'cd_breath',
    description: 'Zwei Übungen, sonst nichts: Kraftausdauer aus der Hüfte und stabile Schultern. Zwischen den Sätzen vollständig erholen.',
    parts: [
      { sets: 10, rest: 45, entries: [['kb_one_arm_swing', 5, 'schwer']] },
      { sets: 5, rest: 60, entries: [['kb_turkish_get_up', 1, 'mittel bis schwer']] },
    ],
  },
  {
    id: 'kb_double_complex', name: 'Doppel-Kettlebell-Komplex', minutes: 35, level: 3, warmup: 'wu_kb_flow', cooldown: 'cd_lower',
    description: 'Jede Minute ein Durchgang aus 2 Cleans, 1 Press und 3 Front Squats mit zwei Glocken. Kompakt und fordernd.',
    parts: [
      main('Komplex im Minutentakt', emom(20), 20, [['kb_armor_building_complex', 1, 'zwei mittlere Glocken']]),
      { sets: 3, rest: 60, entries: [['kb_farmers_carry', '40m', 'schwer']] },
    ],
  },
  {
    id: 'kb_press_ladder', name: 'Clean-&-Press-Leitern', minutes: 40, level: 3, warmup: 'wu_kb', finisher: 'fi_kb_tabata',
    description: 'Steigende Wiederholungen mit einer schweren Glocke. Stoppe jede Leiter, bevor die Technik leidet.',
    parts: [
      { sets: 9, rest: 60, ramp: [1, 2, 3, 1, 2, 3, 1, 2, 3], entries: [['kb_clean_and_press', 1, 'schwer – drei Leitern 1-2-3']] },
      { sets: 3, rest: 75, entries: [['pull_up', 5]] },
    ],
  },
  {
    id: 'kb_legs', name: 'Kettlebell Beine', minutes: 40, level: 2, warmup: 'wu_lower', cooldown: 'cd_lower',
    description: 'Hocken, Ausfallschritte und Hüfte – ohne Rack und Langhantel.',
    parts: [
      { sets: 4, rest: 90, entries: [['kb_double_front_squat', 8, 'schwer']] },
      { sets: 3, rest: 75, entries: [['kb_split_squat', 8, 'mittel']] },
      { sets: 3, rest: 75, entries: [['kb_romanian_deadlift', 10, 'schwer']] },
      { sets: 3, rest: 60, entries: [['kb_cossack_squat', 6, 'leicht'], ['glute_bridge', 15]] },
    ],
  },
  {
    id: 'kb_upper', name: 'Kettlebell Oberkörper', minutes: 40, level: 2, warmup: 'wu_push', cooldown: 'cd_upper',
    description: 'Drücken und Ziehen im Wechsel, zum Schluss Rumpf.',
    parts: [
      { sets: 4, rest: 75, entries: [['kb_press', 6, 'schwer'], ['kb_row', 8, 'schwer']] },
      { sets: 3, rest: 60, entries: [['kb_floor_press', 8, 'mittel bis schwer'], ['kb_high_pull', 8, 'mittel']] },
      { sets: 3, rest: 45, entries: [['kb_halo', 10, 'leicht'], ['kb_plank_pull_through', 8, 'leicht']] },
    ],
  },
  {
    id: 'kb_fat_burn', name: 'Kettlebell Kondition', minutes: 25, level: 2, warmup: 'wu_kb_flow', cooldown: 'cd_breath',
    description: 'Drei Runden mit fester Arbeitszeit. Wähle eine Glocke, mit der du durchkommst.',
    parts: [
      main('Zirkel 40/20', interval(40, 20), 3, [
        ['kb_swing', undefined, 'mittel'], ['kb_goblet_squat', undefined, 'mittel'], ['kb_renegade_row', undefined, 'leicht, abwechselnd'],
        ['kb_thruster', undefined, 'leicht, zur Halbzeit Seite wechseln'], ['kb_russian_twist', undefined, 'leicht'],
      ]),
    ],
  },
  {
    id: 'kb_20min', name: 'Kettlebell Express 20', minutes: 20, level: 1,
    description: 'Eine Glocke, wenig Platz, wenig Zeit. Das Warm-up steckt in der ersten lockeren Runde.',
    parts: [main('Runden sammeln', amrap(18), 1, [['kb_deadlift', 8, 'mittel'], ['kb_goblet_squat', 8], ['kb_row', 8], ['kb_swing', 12], ['push_up', 8]])],
  },
  {
    id: 'kb_long_cycle', name: 'Long Cycle Intervalle', minutes: 35, level: 3, warmup: 'wu_kb_flow', cooldown: 'cd_full',
    description: 'Clean & Jerk im gleichmäßigen Tempo. Pro Intervall nur ein Handwechsel – den Rhythmus finden, nicht sprinten.',
    parts: [main('Long Cycle', interval(120, 90), 5, [['kb_clean_and_jerk', undefined, 'mittel, zur Halbzeit Seite wechseln']]), { sets: 3, rest: 60, entries: [['kb_front_squat', 6, 'mittel']] }],
  },
  {
    id: 'kb_mobility', name: 'Kettlebell Beweglichkeit', minutes: 25, level: 1, cooldown: 'cd_full',
    description: 'Leichte Glocke, langsame Bewegungen. Ideal am Erholungstag.',
    parts: [
      { sets: 2, rest: 30, entries: [['kb_halo', 8, 'leicht'], ['kb_prying_goblet_squat', 6, 'leicht']] },
      { sets: 2, rest: 45, entries: [['kb_arm_bar', 3, 'leicht'], ['kb_windmill', 5, 'leicht']] },
      { sets: 3, rest: 60, entries: [['kb_half_get_up', 3, 'leicht']] },
    ],
  },

  // ── Rudern ─────────────────────────────────────────────
  {
    id: 'row_steady', name: 'Rudern: Grundlage 30 min', minutes: 40, level: 1, warmup: 'wu_row', cooldown: 'cd_lower',
    description: 'Ruhiges Tempo, in dem du noch in ganzen Sätzen reden kannst. Die wichtigste Einheit für die Ausdauer.',
    parts: [{ sets: 1, rest: 0, entries: [['rowing_machine', '1800s', 'Schlagzahl 18–20, gleichmäßig']] }],
  },
  {
    id: 'row_500', name: 'Rudern: 8 × 500 m', minutes: 45, level: 3, warmup: 'wu_row', cooldown: 'cd_lower',
    description: 'Jedes Intervall mit der Satz-Uhr stoppen und den Schnitt pro 500 m gleichmäßig halten. Das erste nicht zu schnell!',
    parts: [{ sets: 8, rest: 120, entries: [['rowing_machine', '500m', 'Schlagzahl 26–30']] }],
  },
  {
    id: 'row_1000', name: 'Rudern: 4 × 1000 m', minutes: 45, level: 3, warmup: 'wu_row', cooldown: 'cd_lower',
    description: 'Längere Intervalle im Schwellenbereich, drei Minuten Pause.',
    parts: [{ sets: 4, rest: 180, entries: [['rowing_machine', '1000m', 'Schlagzahl 24–28']] }],
  },
  {
    id: 'row_pyramid', name: 'Rudern: Pyramide', minutes: 40, level: 2, warmup: 'wu_row', cooldown: 'cd_lower',
    description: '250 – 500 – 750 – 500 – 250 m. Je kürzer, desto schneller.',
    parts: [{ sets: 5, rest: 120, ramp: ['250m', '500m', '750m', '500m', '250m'], entries: [['rowing_machine', '250m', 'Schlagzahl 24–30']] }],
  },
  {
    id: 'row_2k', name: 'Rudern: 2.000-m-Test', minutes: 25, level: 3, warmup: 'wu_row', cooldown: 'cd_lower',
    description: 'Der Klassiker als Leistungsvergleich. Alle 6 bis 8 Wochen wiederholen; die App führt deine Bestzeit.',
    parts: [{ sets: 1, rest: 0, entries: [['rowing_machine', '2000m', 'gleichmäßig beginnen, letzte 500 m steigern']] }],
  },
  {
    id: 'row_kb_hybrid', name: 'Rudern & Kettlebell', minutes: 35, level: 2, warmup: 'wu_kb', cooldown: 'cd_full',
    description: 'Fünf Runden auf Zeit aus Ausdauer und Kraft.',
    parts: [main('Fünf Runden', forTime(28), 5, [['rowing_machine', '400m'], ['kb_swing', 15, 'mittel'], ['kb_goblet_squat', 10, 'mittel'], ['push_up', 10]])],
  },

  // ── Ohne Geräte ────────────────────────────────────────
  {
    id: 'bw_full', name: 'Ganzkörper ohne Geräte', minutes: 30, level: 1, warmup: 'wu_full', cooldown: 'cd_full',
    description: 'Für zu Hause oder unterwegs. Liegestütze bei Bedarf mit erhöhten Händen.',
    parts: [
      { sets: 3, rest: 60, entries: [['bw_squat', 15], ['push_up', 8]] },
      { sets: 3, rest: 60, entries: [['bw_lunge', 10], ['superman', 30]] },
      { sets: 3, rest: 45, entries: [['plank', 40], ['glute_bridge', 15]] },
    ],
  },
  {
    id: 'bw_hiit', name: 'HIIT 20 Minuten', minutes: 25, level: 2, warmup: 'wu_full', cooldown: 'cd_breath',
    description: 'Vier Runden mit 40 Sekunden Arbeit und 20 Sekunden Pause.',
    parts: [main('HIIT-Zirkel', interval(40, 20), 4, [['burpee'], ['jump_squat'], ['mountain_climber'], ['skater_jump']])],
  },

  // ── Kurz- und Langhantel ───────────────────────────────
  {
    id: 'db_full', name: 'Kurzhantel Ganzkörper', minutes: 45, level: 1, warmup: 'wu_full', cooldown: 'cd_full',
    description: 'Sechs Grundübungen mit Kurzhanteln und Bank.',
    parts: [
      { sets: 3, rest: 90, entries: [['db_goblet_squat', 10]] },
      { sets: 3, rest: 90, entries: [['db_bench_press', 10]] },
      { sets: 3, rest: 75, entries: [['db_row', 10]] },
      { sets: 3, rest: 75, entries: [['db_romanian_deadlift', 10]] },
      { sets: 3, rest: 60, entries: [['seated_db_press', 10], ['db_curl', 12]] },
    ],
  },
  {
    id: 'db_upper', name: 'Kurzhantel Oberkörper', minutes: 45, level: 2, warmup: 'wu_push', finisher: 'fi_db_arms',
    description: 'Drücken und Ziehen im Supersatz, zum Schluss ein Arm-Finisher.',
    parts: [
      { sets: 4, rest: 90, entries: [['db_incline_bench_press', 8], ['db_chest_supported_row', 10]] },
      { sets: 3, rest: 75, entries: [['arnold_press', 10], ['rear_delt_fly', 12]] },
    ],
  },
  {
    id: 'bb_full_a', name: 'Langhantel Ganzkörper A', minutes: 60, level: 2, warmup: 'wu_lower', cooldown: 'cd_breath',
    description: 'Kniebeuge, Bankdrücken, Rudern: jede Woche etwas mehr Gewicht. Wechsel mit Ganzkörper B.',
    parts: [
      { sets: 3, rest: 180, entries: [['back_squat', 5]] },
      { sets: 3, rest: 150, entries: [['bb_bench_press', 5]] },
      { sets: 3, rest: 120, entries: [['bb_row', 8]] },
      { sets: 3, rest: 60, entries: [['plank', 45]] },
    ],
  },
  {
    id: 'bb_full_b', name: 'Langhantel Ganzkörper B', minutes: 60, level: 2, warmup: 'wu_lower', cooldown: 'cd_breath',
    description: 'Kreuzheben, Schulterdrücken und Klimmzüge. Wechsel mit Ganzkörper A.',
    parts: [
      { sets: 3, rest: 180, entries: [['deadlift', 5]] },
      { sets: 3, rest: 150, entries: [['ohp', 5]] },
      { sets: 3, rest: 120, entries: [['pull_up', 6]] },
      { sets: 3, rest: 90, entries: [['front_squat', 6, 'leicht bis mittel']] },
    ],
  },

  // ── Laufen ─────────────────────────────────────────────
  {
    id: 'run_easy', name: 'Lockerer Lauf 5 km', minutes: 45, level: 1, warmup: 'wu_run', cooldown: 'cd_lower',
    description: 'Gemütliches Tempo. Gehpausen sind erlaubt.',
    parts: [{ sets: 1, rest: 0, entries: [['running', '5000m', 'locker, du kannst noch reden']] }],
  },
  {
    id: 'run_intervals', name: 'Lauf-Intervalle 6 × 400 m', minutes: 40, level: 2, warmup: 'wu_run', cooldown: 'cd_lower',
    description: 'Einlaufen, sechs zügige Runden, auslaufen. Jede Runde mit der Satz-Uhr stoppen.',
    parts: [
      { sets: 1, rest: 60, entries: [['running', '1000m', 'einlaufen, locker']] },
      { sets: 6, rest: 90, entries: [['running', '400m', 'zügig, gleichmäßig']] },
      { sets: 1, rest: 0, entries: [['running', '1000m', 'auslaufen, locker']] },
    ],
  },
];

export const LIBRARY_PROGRAMS: LibraryProgram[] = [
  {
    id: 'pr_kb_start', name: 'Kettlebell-Start', level: 1, workouts: ['kb_start', 'kb_20min', 'kb_mobility'],
    description: '3 Tage pro Woche für die ersten Wochen: Technik, Kondition und Beweglichkeit.',
  },
  {
    id: 'pr_kb_strong', name: 'Kettlebell-Kraft', level: 2, workouts: ['kb_full_a', 'kb_swing_getup', 'kb_full_b'],
    description: '3 Tage pro Woche: zwei Ganzkörpertage und dazwischen Swings und Get-ups.',
  },
  {
    id: 'pr_hybrid', name: 'Hybrid: Kraft & Rudern', level: 2, workouts: ['kb_full_a', 'row_steady', 'kb_full_b', 'row_pyramid'],
    description: '4 Tage pro Woche: Kettlebell-Kraft im Wechsel mit Ruderergometer.',
  },
  {
    id: 'pr_barbell', name: 'Langhantel-Basis', level: 2, workouts: ['bb_full_a', 'bb_full_b'],
    description: '2 bis 3 Tage pro Woche, A und B immer im Wechsel.',
  },
];

export const LIBRARY_BLOCKS: LibraryBlock[] = [...WARMUPS, ...FINISHERS, ...COOLDOWNS];
const byId = new Map(LIBRARY_BLOCKS.map((b) => [b.id, b]));
export const libraryBlock = (id: string) => byId.get(id);
export const libraryWorkout = (id: string) => LIBRARY_WORKOUTS.find((w) => w.id === id);
