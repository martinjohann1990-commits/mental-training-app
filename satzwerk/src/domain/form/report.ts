import type { FormFinding, FormResult } from './analyze';

/** Standbild mit Körperpunkten (je Punkt x, y, Sichtbarkeit). */
export type FormImage = { file: string; atMs: number; finding: string | null; points: number[]; width: number; height: number };

const MAX_IMAGES = 4;

/** Welche Standbilder gezeigt werden: je Befund die deutlichste Stelle, sonst der Umkehrpunkt einer guten Wiederholung. */
export function keyMoments(r: FormResult): { atMs: number; finding: string | null }[] {
  if (r.findings.length > 0) return r.findings.slice(0, MAX_IMAGES).map((f) => ({ atMs: f.atMs, finding: f.id }));
  const rep = r.reps[Math.floor(r.reps.length / 2)];
  return rep ? [{ atMs: rep.workMs, finding: null }] : [];
}

export const cleanReps = (r: FormResult): number => r.reps.filter((x) => x.issues.length === 0).length;

export function repsText(f: FormFinding, total: number): string {
  if (total === 1) return 'in deiner Wiederholung';
  if (f.reps.length === total) return `in allen ${total} Wiederholungen`;
  const list = f.reps.length === 1 ? `${f.reps[0]}` : `${f.reps.slice(0, -1).join(', ')} und ${f.reps[f.reps.length - 1]}`;
  return `bei Wiederholung ${list}`;
}

/** Kurzfazit: sagt zuerst, woran man als Nächstes arbeiten sollte. */
export function summary(r: FormResult): { title: string; text: string } {
  const total = r.reps.length;
  if (r.findings.length === 0) {
    return { title: 'Keine Auffälligkeiten', text: total === 1 ? 'Die Wiederholung passt in allen geprüften Punkten.' : `Alle ${total} Wiederholungen passen in den geprüften Punkten.` };
  }
  const first = r.findings[0];
  return { title: `Achte zuerst auf: ${first.title}`, text: `${cleanReps(r)} von ${total} ${total === 1 ? 'Wiederholung' : 'Wiederholungen'} ohne Auffälligkeit.` };
}
