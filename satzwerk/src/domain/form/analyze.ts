import { computeMetrics, isNum, type PoseFrames, type View } from './pose';
import type { CheckView, Profile, ProfileKey } from './profiles';
import { findReps, plausibleReps } from './reps';

export type FormFinding = {
  id: string;
  title: string;
  fix: string;
  major: boolean;
  /** Nummern der betroffenen Wiederholungen (ab 1). */
  reps: number[];
  /** Zeitpunkt der deutlichsten Stelle im Video. */
  atMs: number;
};
export type FormRep = { startMs: number; workMs: number; endMs: number; issues: string[] };
export type FormResult = {
  version: 1;
  profile: ProfileKey;
  view: CheckView;
  reps: FormRep[];
  findings: FormFinding[];
  /** Punkte, die in (fast) allen Wiederholungen gepasst haben. */
  good: string[];
  hints: string[];
};
export type FormOutcome = { ok: true; result: FormResult } | { ok: false; title: string; text: string };

/** Schräg gefilmt zählt als seitlich, wenn die Übung von der Seite geprüft wird. */
const pickView = (view: View, profile: Profile): CheckView => (view === 'front' || !profile.views.includes('side') ? 'front' : 'side');

const fail = (title: string, text: string): FormOutcome => ({ ok: false, title, text });

export function analyzeForm(frames: PoseFrames, profile: Profile): FormOutcome {
  const m = computeMetrics(frames, !!profile.armDriven);
  if (!m) return fail('Niemand erkannt', 'Im Video war kein Körper gut genug zu sehen. Film mit gutem Licht und so, dass dein ganzer Körper im Bild ist.');

  const view: CheckView = pickView(m.view, profile);
  if (m.view === 'front' && !profile.views.includes('front')) return fail('Bitte von der Seite filmen', `${profile.camera} Von vorn lässt sich diese Übung nicht beurteilen.`);

  const signal = profile.signal(m);
  if (signal.filter(isNum).length < signal.length * 0.4) {
    return fail('Zu wenig zu sehen', 'Wichtige Gelenke waren oft verdeckt oder außerhalb des Bildes. Stell das Handy weiter weg und trag möglichst enge Kleidung.');
  }
  const reps = plausibleReps(findReps(signal, m.times, profile.work, profile.minAmplitude), m, signal, profile.feetFixed);
  if (reps.length === 0) return fail('Keine Wiederholung erkannt', `Film mindestens eine ganze Wiederholung mit Anfang und Ende. ${profile.camera}`);

  const checks = profile.checks.filter((c) => c.views.includes(view));
  const issues: string[][] = reps.map(() => []);
  const findings: FormFinding[] = [];
  const good: string[] = [];
  for (const c of checks) {
    const measured = reps.filter((r) => isNum(c.needs(m, r))).length;
    if (measured < Math.max(1, reps.length * 0.5)) continue;
    const hits = reps.map((r) => c.test(m, r));
    const bad = hits.flatMap((h, i) => (h ? [{ ...h, rep: i }] : []));
    if (bad.length === 0) {
      good.push(c.good);
      continue;
    }
    bad.forEach((b) => issues[b.rep].push(c.id));
    const values = bad.map((b) => b.value);
    const worst = bad[values.indexOf(c.dir === 'high' ? Math.max(...values) : Math.min(...values))];
    findings.push({ id: c.id, title: c.title, fix: c.fix, major: !!c.major, reps: bad.map((b) => b.rep + 1), atMs: m.times[worst.at] });
  }
  findings.sort((a, b) => Number(b.major) - Number(a.major) || b.reps.length - a.reps.length);

  const hints: string[] = [];
  if (m.view === 'diagonal') hints.push('Das Video ist schräg aufgenommen, dadurch werden Winkel ungenauer. Stell das Handy nächstes Mal genau seitlich auf.');
  const other = profile.views.filter((v) => v !== view && profile.checks.some((c) => c.views.includes(v) && !c.views.includes(view)));
  if (other.length > 0) hints.push(view === 'side' ? 'Von vorn gefilmt prüft die App zusätzlich Knie oder Arme im Seitenvergleich.' : 'Von der Seite gefilmt prüft die App zusätzlich Tiefe, Streckung und Oberkörper.');

  return {
    ok: true,
    result: {
      version: 1,
      profile: profile.key,
      view,
      reps: reps.map((r, i) => ({ startMs: m.times[r.start], workMs: m.times[r.work], endMs: m.times[r.end], issues: issues[i] })),
      findings,
      good,
      hints,
    },
  };
}
