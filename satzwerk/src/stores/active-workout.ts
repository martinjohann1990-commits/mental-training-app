import { create } from 'zustand';

import { deleteSetting, readSetting, writeSetting } from '@/db/repo/settings';
import * as ops from '@/domain/draft-ops';
import type { LoggingType } from '@/domain/catalog';
import { type DraftExercise, type DraftSet, fieldsFor, type IntervalConfig, restAfterSet, type SetTimer, setTimerSeconds, type SetValues, toggleSupersetWithNext, type WorkoutDraft } from '@/domain/workout';
import { cancelRestEnd, scheduleRestEnd, scheduleSetEnd } from '@/lib/rest-alerts';

const STORAGE_KEY = 'activeWorkout';

type State = {
  draft: WorkoutDraft | null;
  /** Kurzer Hinweis, z. B. „Supersatz – weiter mit …“ (id ändert sich bei jedem neuen Hinweis). */
  hint: { id: number; text: string } | null;
  clearHint: () => void;
  /** Ist der Workout-Bildschirm irgendwo im Navigationsstapel geöffnet? */
  screenOpen: boolean;
  setScreenOpen: (open: boolean) => void;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  start: (init: { name: string; routineId?: string | null; exercises?: DraftExercise[] }) => void;
  discard: () => void;
  rename: (name: string) => void;
  setExercises: (fn: (list: DraftExercise[]) => DraftExercise[]) => void;
  addExercises: (ids: string[]) => void;
  removeExercise: (exKey: string) => void;
  moveExercise: (exKey: string, delta: -1 | 1) => void;
  patchExercise: (exKey: string, patch: Partial<Pick<DraftExercise, 'note' | 'restSeconds' | 'interval'>>) => void;
  toggleSuperset: (exKey: string) => void;
  addSet: (exKey: string) => void;
  removeSet: (exKey: string, setKey: string) => void;
  patchSet: (exKey: string, setKey: string, patch: Partial<DraftSet>) => void;
  /** false = Satz hatte keine Werte und wurde nicht abgehakt. */
  toggleSet: (
    exKey: string,
    setKey: string,
    loggingType: LoggingType,
    fallback: SetValues | null,
    nextExerciseName?: string,
  ) => boolean;
  applyInterval: (exKey: string, config: IntervalConfig, totalReps: number | null) => void;
  /** Satz-Uhr starten; eine laufende Pause endet damit. */
  startSetTimer: (init: Pick<SetTimer, 'ex' | 'set' | 'target' | 'autoStop' | 'loggingType' | 'fallback' | 'next'>) => void;
  /** Anhalten bzw. weiterlaufen lassen. */
  pauseSetTimer: () => void;
  cancelSetTimer: () => void;
  /** Zeit eintragen und den Satz abhaken. */
  finishSetTimer: () => void;
  startRest: (seconds: number, nextExerciseName?: string) => void;
  adjustRest: (deltaSeconds: number) => void;
  skipRest: () => void;
  /** Pause mit festem Ende setzen bzw. beenden (Uhr-App). */
  setRest: (rest: { endsAt: number; total: number } | null, nextExerciseName?: string) => void;
  /** Entwurf komplett ersetzen, z. B. ein auf der Uhr gestartetes Workout. */
  replaceDraft: (draft: WorkoutDraft) => void;
  /** Sofort speichern statt verzögert: Im Hintergrund laufen keine Timer. */
  flush: () => Promise<void>;
};

let persistTimer: ReturnType<typeof setTimeout> | null = null;
const save = (draft: WorkoutDraft | null) => (draft ? writeSetting(STORAGE_KEY, draft) : deleteSetting(STORAGE_KEY));
function persist(draft: WorkoutDraft | null) {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => void save(draft), 250);
}

export const useActiveWorkout = create<State>((set, get) => {
  /** Ändert den Entwurf und speichert ihn (verzögert) in der DB. */
  const update = (fn: (d: WorkoutDraft) => WorkoutDraft) => {
    const d = get().draft;
    if (!d) return;
    let next = fn(d);
    // Satz gelöscht oder (z. B. auf der Uhr) abgehakt: Die Satz-Uhr hat nichts mehr zu messen.
    const { timer } = next;
    if (timer && next.exercises !== d.exercises && next.exercises.find((e) => e.key === timer.ex)?.sets.find((s) => s.key === timer.set)?.completed !== false) {
      void cancelRestEnd(timer.notificationId);
      next = { ...next, timer: null };
    }
    set({ draft: next });
    persist(next);
  };
  /** Meldung für das Ende der Vorgabe, falls das Handy dann gesperrt ist. */
  const planSetEnd = () => {
    const t = get().draft?.timer;
    if (!t?.target || t.pausedAt !== null) return;
    const left = t.target - setTimerSeconds(t, Date.now());
    if (left <= 0) return;
    void scheduleSetEnd(left).then((notificationId) => {
      const cur = get().draft?.timer;
      if (cur && cur.set === t.set && cur.startedAt === t.startedAt && cur.pausedAt === null) update((d) => ({ ...d, timer: { ...cur, notificationId } }));
      else void cancelRestEnd(notificationId);
    });
  };
  const updateList = (fn: (l: DraftExercise[]) => DraftExercise[]) => update((d) => ({ ...d, exercises: fn(d.exercises) }));

  return {
    draft: null,
    hint: null,
    clearHint: () => set({ hint: null }),
    screenOpen: false,
    setScreenOpen: (screenOpen) => set({ screenOpen }),
    hydrated: false,
    hydrate: async () => {
      const saved = (await readSetting(STORAGE_KEY)) as WorkoutDraft | null;
      const valid = saved && typeof saved === 'object' && Array.isArray(saved.exercises) ? saved : null;
      // Abgelaufene Pause nicht wiederherstellen.
      if (valid?.rest && valid.rest.endsAt < Date.now()) valid.rest = null;
      set({ draft: valid, hydrated: true });
    },
    start: ({ name, routineId = null, exercises = [] }) => {
      const draft: WorkoutDraft = { name, routineId, startedAt: Date.now(), exercises, rest: null };
      set({ draft });
      persist(draft);
    },
    discard: () => {
      void cancelRestEnd(get().draft?.rest?.notificationId);
      void cancelRestEnd(get().draft?.timer?.notificationId);
      set({ draft: null });
      persist(null);
    },
    rename: (name) => update((d) => ({ ...d, name })),
    setExercises: (fn) => updateList(fn),
    addExercises: (ids) => updateList((l) => ops.addExercises(l, ids)),
    removeExercise: (k) => updateList((l) => ops.removeExercise(l, k)),
    moveExercise: (k, delta) => updateList((l) => ops.moveExercise(l, k, delta)),
    patchExercise: (k, patch) => updateList((l) => ops.patchExercise(l, k, patch)),
    toggleSuperset: (k) => updateList((l) => toggleSupersetWithNext(l, l.findIndex((e) => e.key === k))),
    addSet: (k) => updateList((l) => ops.addSet(l, k)),
    removeSet: (k, s) => updateList((l) => ops.removeSet(l, k, s)),
    patchSet: (k, s, patch) => updateList((l) => ops.patchSet(l, k, s, patch)),
    toggleSet: (exKey, setKey, loggingType, fallback, nextExerciseName) => {
      const d = get().draft;
      if (!d) return false;
      const wasCompleted = d.exercises.find((e) => e.key === exKey)?.sets.find((s) => s.key === setKey)?.completed;
      // Läuft für diesen Satz die Uhr, zählt ihre Zeit.
      const timed =
        d.timer?.set === setKey && !wasCompleted
          ? ops.patchSet(d.exercises, exKey, setKey, { duration: Math.max(1, Math.round(setTimerSeconds(d.timer, Date.now()))) })
          : d.exercises;
      const next = ops.toggleSetComplete(timed, exKey, setKey, loggingType, fallback);
      if (!next) return false;
      update((dd) => ({ ...dd, exercises: next }));
      if (!wasCompleted) {
        const idx = next.findIndex((e) => e.key === exKey);
        const rest = restAfterSet(next, idx);
        if (rest > 0) get().startRest(rest, nextExerciseName);
        else if (next[idx]?.supersetGroup !== null) {
          // Im Supersatz/Zirkel läuft die Pause erst nach der letzten Übung der Runde.
          const group = next.filter((e) => e.supersetGroup === next[idx].supersetGroup);
          const label = group.length > 2 ? 'Zirkel' : 'Supersatz';
          set({ hint: { id: Date.now(), text: `${label}: ohne Pause weiter${nextExerciseName ? ` mit ${nextExerciseName}` : ''} – Pause nach der Runde` } });
        }
      }
      return true;
    },
    applyInterval: (k, config, totalReps) => updateList((l) => ops.applyIntervalResult(l, k, config, { totalReps })),
    startSetTimer: (init) => {
      const d = get().draft;
      if (!d) return;
      if (d.rest) get().skipRest();
      void cancelRestEnd(d.timer?.notificationId);
      const startedAt = Date.now();
      update((dd) => ({ ...dd, timer: { ...init, startedAt, pausedAt: null, notificationId: null } }));
      planSetEnd();
    },
    pauseSetTimer: () => {
      const t = get().draft?.timer;
      if (!t) return;
      const now = Date.now();
      void cancelRestEnd(t.notificationId);
      update((d) => ({ ...d, timer: t.pausedAt === null ? { ...t, pausedAt: now, notificationId: null } : { ...t, startedAt: t.startedAt + now - t.pausedAt, pausedAt: null, notificationId: null } }));
      planSetEnd();
    },
    cancelSetTimer: () => {
      void cancelRestEnd(get().draft?.timer?.notificationId);
      update((d) => ({ ...d, timer: null }));
    },
    finishSetTimer: () => {
      const d = get().draft;
      const t = d?.timer;
      if (!d || !t) return;
      const elapsed = setTimerSeconds(t, Date.now());
      const seconds = Math.max(1, Math.round(t.autoStop && t.target ? Math.min(elapsed, t.target) : elapsed));
      const set_ = d.exercises.find((e) => e.key === t.ex)?.sets.find((s) => s.key === t.set);
      void cancelRestEnd(t.notificationId);
      if (!set_) return update((dd) => ({ ...dd, timer: null }));
      const needsReps = fieldsFor(t.loggingType).includes('reps') && !set_.reps && !set_.repsRight && !t.fallback?.reps && !t.fallback?.repsRight;
      update((dd) => ({ ...dd, timer: null, exercises: ops.patchSet(dd.exercises, t.ex, t.set, { duration: seconds }) }));
      if (needsReps) return set({ hint: { id: Date.now(), text: 'Satzzeit gespeichert – trage die Wdh. ein und hake den Satz ab' } });
      get().toggleSet(t.ex, t.set, t.loggingType, t.fallback, t.next ?? undefined);
    },
    startRest: (seconds, nextExerciseName) => get().setRest({ endsAt: Date.now() + seconds * 1000, total: seconds }, nextExerciseName),
    setRest: (rest, nextExerciseName) => {
      const d = get().draft;
      if (!d) return;
      const seconds = rest ? (rest.endsAt - Date.now()) / 1000 : 0;
      void cancelRestEnd(d.rest?.notificationId);
      if (!rest || seconds <= 0) return update((dd) => ({ ...dd, rest: null }));
      const { endsAt, total } = rest;
      update((dd) => ({ ...dd, rest: { endsAt, total, notificationId: null } }));
      void scheduleRestEnd(seconds, nextExerciseName).then((notificationId) => {
        // Nur übernehmen, wenn die Pause inzwischen nicht ersetzt wurde.
        if (get().draft?.rest?.endsAt === endsAt) update((dd) => ({ ...dd, rest: dd.rest && { ...dd.rest, notificationId } }));
        else void cancelRestEnd(notificationId);
      });
    },
    adjustRest: (delta) => {
      const r = get().draft?.rest;
      if (!r) return;
      const remaining = Math.round((r.endsAt - Date.now()) / 1000) + delta;
      if (remaining <= 0) get().skipRest();
      else get().startRest(remaining);
    },
    skipRest: () => get().setRest(null),
    replaceDraft: (draft) => {
      void cancelRestEnd(get().draft?.rest?.notificationId);
      set({ draft });
      persist(draft);
    },
    flush: async () => {
      if (persistTimer) clearTimeout(persistTimer);
      persistTimer = null;
      await save(get().draft);
    },
  };
});
