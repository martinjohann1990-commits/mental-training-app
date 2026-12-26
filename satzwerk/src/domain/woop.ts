/** Mentaltraining nach WOOP (Gabriele Oettingen): Wunsch, Ergebnis, Hindernis, Plan. Rein und testbar. */

export type WoopOutcome = 'used' | 'missed' | 'none';
export type WoopInput = { wish: string; outcome: string; obstacle: string; whenText: string; thenText: string; reminderTime: string | null };
export type WoopStep = 'wish' | 'outcome' | 'obstacle' | 'plan';
export const WOOP_STEPS: WoopStep[] = ['wish', 'outcome', 'obstacle', 'plan'];

export const MAX_TEXT = 200;

/** Teilsatz säubern: doppeltes „Wenn“/„dann“ und Satzzeichen am Ende entfernen. */
function clause(text: string, lead: RegExp): string {
  return text.trim().replace(lead, '').replace(/[\s.,;!]+$/, '');
}

export function planSentence(whenText: string, thenText: string): string {
  return `Wenn ${clause(whenText, /^wenn\s+/i)}, dann ${clause(thenText, /^dann\s+/i)}.`;
}

const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** Fehlertext für einen Schritt oder null. */
export function validateStep(step: WoopStep, w: WoopInput): string | null {
  if (step === 'wish' && !w.wish.trim()) return 'Schreib deinen Wunsch auf.';
  if (step === 'outcome' && !w.outcome.trim()) return 'Schreib auf, was das Schönste daran wäre.';
  if (step === 'obstacle' && !w.obstacle.trim()) return 'Schreib auf, was in dir dich aufhält.';
  if (step === 'plan') {
    if (!clause(w.whenText, /^wenn(\s+|$)/i)) return 'Ergänze, wann das Hindernis auftaucht.';
    if (!clause(w.thenText, /^dann(\s+|$)/i)) return 'Ergänze, was du dann tust.';
    if (w.reminderTime && !TIME.test(w.reminderTime)) return 'Uhrzeit bitte als HH:MM, z. B. 07:30.';
  }
  return null;
}

export function validateWoop(w: WoopInput): string | null {
  for (const s of WOOP_STEPS) {
    const e = validateStep(s, w);
    if (e) return e;
  }
  return null;
}

/** Beispiele rund ums Training; ein Tipp füllt Hindernis und Plan vor. */
export const OBSTACLES: { label: string; obstacle: string; whenText: string; thenText: string }[] = [
  {
    label: 'Zu müde',
    obstacle: 'Nach der Arbeit bin ich müde und will nur aufs Sofa.',
    whenText: 'ich nach der Arbeit müde aufs Sofa will',
    thenText: 'ziehe ich sofort meine Sportsachen an und mache nur den ersten Satz',
  },
  {
    label: 'Keine Zeit',
    obstacle: 'Ich rede mir ein, dass sich ein kurzes Training nicht lohnt.',
    whenText: 'ich denke, dass die Zeit nicht reicht',
    thenText: 'trainiere ich 15 Minuten statt gar nicht',
  },
  {
    label: 'Zweifel vor schweren Sätzen',
    obstacle: 'Vor einem schweren Satz zweifle ich an mir.',
    whenText: 'ich vor einem schweren Satz zweifle',
    thenText: 'atme ich dreimal ruhig aus und denke nur an die erste Wiederholung',
  },
  {
    label: 'Zu viel auf einmal',
    obstacle: 'Ich will zu schnell zu viel und werde unsauber.',
    whenText: 'meine Technik unsauber wird',
    thenText: 'beende ich den Satz und nehme das nächste Mal weniger Gewicht',
  },
  {
    label: 'Handy lenkt ab',
    obstacle: 'In den Pausen bleibe ich am Handy hängen.',
    whenText: 'ich in der Pause eine andere App öffnen will',
    thenText: 'lege ich das Handy weg und trinke einen Schluck Wasser',
  },
];

/** Schritte der geführten Vorstellungsübung. */
export function practiceSteps(w: Pick<WoopInput, 'wish' | 'outcome' | 'obstacle' | 'whenText' | 'thenText'>): { title: string; text: string; hint: string; seconds: number }[] {
  return [
    { title: 'Ankommen', text: w.wish, hint: 'Setz dich ruhig hin und atme ein paar Mal langsam aus. Denk an deinen Wunsch.', seconds: 20 },
    { title: 'Ergebnis', text: w.outcome, hint: 'Stell dir vor, es ist geschafft. Was siehst du? Wie fühlt es sich an?', seconds: 45 },
    { title: 'Hindernis', text: w.obstacle, hint: 'Stell dir jetzt genau den Moment vor, in dem es schwierig wird. Weich ihm nicht aus.', seconds: 45 },
    { title: 'Plan', text: planSentence(w.whenText, w.thenText), hint: 'Sag dir den Satz dreimal innerlich vor und sieh dich dabei handeln.', seconds: 30 },
  ];
}

export type WoopLog = { day: string; practiced: boolean; outcome: WoopOutcome | null };

/** Wie oft der Plan geholfen hat; Tage ohne Hindernis zählen nicht mit. */
export function woopStats(logs: WoopLog[]): { practiced: number; used: number; faced: number } {
  const used = logs.filter((l) => l.outcome === 'used').length;
  return { practiced: logs.filter((l) => l.practiced).length, used, faced: used + logs.filter((l) => l.outcome === 'missed').length };
}
