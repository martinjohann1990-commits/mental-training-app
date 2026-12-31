/**
 * Reine Operationen auf einer Übungsliste (Routinen-Editor und Live-Workout teilen sie sich).
 */
import type { LoggingType } from './catalog';
import {
  DEFAULT_REST_SECONDS,
  type DraftExercise,
  type DraftSet,
  emptySet,
  fieldsFor,
  hasValues,
  type IntervalConfig,
  newKey,
  normalizeGroups,
  type SetValues,
  withoutSetTime,
} from './workout';
import type { PlannedSet } from './strength';

export type ExerciseList = DraftExercise[];

export function newDraftExercise(exerciseId: string, restSeconds = DEFAULT_REST_SECONDS): DraftExercise {
  return { key: newKey(), exerciseId, supersetGroup: null, restSeconds, note: '', interval: null, sets: [emptySet()] };
}

function mapExercise(list: ExerciseList, exKey: string, fn: (e: DraftExercise) => DraftExercise): ExerciseList {
  return list.map((e) => (e.key === exKey ? fn(e) : e));
}

export function addExercises(list: ExerciseList, exerciseIds: string[], restSeconds?: number): ExerciseList {
  return [...list, ...exerciseIds.map((id) => newDraftExercise(id, restSeconds))];
}

/** Übungen, die einen Block bilden (gleiche Block-ID), als zusammenhängende Abschnitte. */
export type Segment = { key: string; block: DraftExercise['block']; exercises: DraftExercise[] };
export function segments(list: ExerciseList): Segment[] {
  const out: Segment[] = [];
  for (const e of list) {
    const last = out[out.length - 1];
    if (e.block && last?.block?.id === e.block.id) last.exercises.push(e);
    else out.push({ key: e.key, block: e.block ?? null, exercises: [e] });
  }
  return out;
}

export type BlockPosition = 'start' | 'next' | 'end';

/** Stelle in der Liste; „next“ = nach der Übung, bei der zuletzt etwas abgehakt wurde. Supersätze und Blöcke werden nicht zerteilt. */
export function blockIndex(list: ExerciseList, position: BlockPosition): number {
  if (position === 'start') return 0;
  if (position === 'end') return list.length;
  let i = list.findLastIndex((e) => e.sets.some((s) => s.completed)) + 1;
  while (i > 0 && i < list.length) {
    const [a, b] = [list[i - 1], list[i]];
    const same = (a.supersetGroup !== null && a.supersetGroup === b.supersetGroup) || (!!a.block && a.block.id === b.block?.id);
    if (!same) break;
    i += 1;
  }
  return i;
}

/** Setzt fertige Übungen (Warm-up, Finisher …) ein; ihre Supersatz-Nummern werden an die Liste angepasst. */
export function insertExercises(list: ExerciseList, added: ExerciseList, position: BlockPosition): ExerciseList {
  const offset = Math.max(0, ...list.map((e) => e.supersetGroup ?? 0));
  const at = blockIndex(list, position);
  const block = added.map((e) => (e.supersetGroup === null ? e : { ...e, supersetGroup: e.supersetGroup + offset }));
  return regroupByAdjacency([...list.slice(0, at), ...block, ...list.slice(at)]);
}

/** Entfernt die Übungen eines Blocks; bereits abgehakte Sätze bleiben. */
export function removeBlock(list: ExerciseList, keys: string[]): ExerciseList {
  return normalizeGroups(
    list.flatMap((e) => {
      if (!keys.includes(e.key)) return [e];
      const done = e.sets.filter((s) => s.completed);
      return done.length ? [{ ...e, sets: done }] : [];
    }),
  );
}

/** Alle offenen Sätze dieser Übungen abhaken (z. B. Warm-up erledigt). */
export function completeSets(list: ExerciseList, keys: string[]): ExerciseList {
  return list.map((e) => (keys.includes(e.key) ? { ...e, sets: e.sets.map((s) => ({ ...s, completed: true })) } : e));
}

/** Gewicht in alle offenen Sätze einer Übung eintragen (Block-Ansicht). */
export function setOpenWeights(list: ExerciseList, exKey: string, weight: number | null): ExerciseList {
  return mapExercise(list, exKey, (e) => ({ ...e, sets: e.sets.map((s) => (s.completed ? s : { ...s, weight })) }));
}

export function removeExercise(list: ExerciseList, exKey: string): ExerciseList {
  return normalizeGroups(list.filter((e) => e.key !== exKey));
}

export function moveExercise(list: ExerciseList, exKey: string, delta: -1 | 1): ExerciseList {
  const i = list.findIndex((e) => e.key === exKey);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const copy = [...list];
  [copy[i], copy[j]] = [copy[j], copy[i]];
  return regroupByAdjacency(copy);
}

/**
 * Supersätze bestehen aus aufeinanderfolgenden Übungen: Nach dem Umsortieren
 * bekommt jeder zusammenhängende Abschnitt seine eigene Gruppe.
 */
function regroupByAdjacency(list: ExerciseList): ExerciseList {
  let g = 0;
  return normalizeGroups(
    list.map((e, i) => {
      if (e.supersetGroup === null) return e;
      if (i === 0 || list[i - 1].supersetGroup !== e.supersetGroup) g += 1;
      return { ...e, supersetGroup: g };
    }),
  );
}

/** Verschiebt eine Übung an eine beliebige Position (Drag & Drop). */
export function moveExerciseTo(list: ExerciseList, exKey: string, to: number): ExerciseList {
  const from = list.findIndex((e) => e.key === exKey);
  if (from < 0 || from === to || to < 0 || to >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return regroupByAdjacency(copy);
}

/**
 * Tauscht eine Übung aus; Satzanzahl, Satztypen, Wdh., Pause und Supersatz bleiben, das Gewicht wird geleert.
 * Bereits abgehakte Sätze gehören zur alten Übung: Sie bleibt damit stehen, die neue
 * Übung folgt direkt danach mit den offenen Sätzen.
 */
export function replaceExercise(list: ExerciseList, exKey: string, newExerciseId: string): ExerciseList {
  return list.flatMap((e) => {
    if (e.key !== exKey || e.exerciseId === newExerciseId) return [e];
    const done = e.sets.filter((s) => s.completed);
    const open = e.sets.filter((s) => !s.completed).map((s) => ({ ...s, weight: null, rpe: null, note: '' }));
    const fresh: DraftExercise = { ...e, key: newKey(), exerciseId: newExerciseId, note: '', sets: open.length ? open : [emptySet()] };
    return done.length ? [{ ...e, sets: done }, fresh] : [fresh];
  });
}

/** Rückgängig: gelöschte Übung samt früherer Supersatz-Zuordnung wieder einsetzen. */
export function restoreExercise(list: ExerciseList, before: ExerciseList, exKey: string): ExerciseList {
  const index = before.findIndex((e) => e.key === exKey);
  if (index < 0 || list.some((e) => e.key === exKey)) return list;
  const copy = [...list];
  copy.splice(Math.min(index, copy.length), 0, before[index]);
  const groups = new Map(before.map((e) => [e.key, e.supersetGroup]));
  return regroupByAdjacency(copy.map((e) => (groups.has(e.key) ? { ...e, supersetGroup: groups.get(e.key)! } : e)));
}

/** Rückgängig: gelöschten Satz an alter Stelle wieder einsetzen. */
export function insertSet(list: ExerciseList, exKey: string, index: number, set: DraftSet): ExerciseList {
  return mapExercise(list, exKey, (e) => {
    if (e.sets.some((s) => s.key === set.key)) return e;
    const sets = [...e.sets];
    sets.splice(Math.min(index, sets.length), 0, set);
    return { ...e, sets };
  });
}

/** Ersetzt offene Aufwärmsätze durch den Vorschlag (abgehakte bleiben). */
export function setWarmups(list: ExerciseList, exKey: string, plan: PlannedSet[]): ExerciseList {
  return mapExercise(list, exKey, (e) => {
    const done = e.sets.filter((s) => s.type === 'warmup' && s.completed);
    const rest = e.sets.filter((s) => s.type !== 'warmup');
    return { ...e, sets: [...done, ...plan.map((p) => ({ ...emptySet('warmup'), weight: p.weight, reps: p.reps })), ...rest] };
  });
}

/** Trägt Gewicht (und Wdh.) in alle offenen Arbeitssätze ein. */
export function fillOpenSets(list: ExerciseList, exKey: string, values: { weight: number; reps: number }, perSide: boolean): ExerciseList {
  return mapExercise(list, exKey, (e) => ({
    ...e,
    sets: e.sets.map((s) =>
      s.completed || s.type === 'warmup' ? s : { ...s, weight: values.weight, reps: values.reps, repsRight: perSide ? values.reps : s.repsRight },
    ),
  }));
}

/** Ersetzt alle offenen Sätze durch einen geplanten Ablauf (z. B. 1RM-Test). */
export function replaceOpenSets(list: ExerciseList, exKey: string, plan: (PlannedSet & { attempt: boolean })[], perSide: boolean): ExerciseList {
  return mapExercise(list, exKey, (e) => ({
    ...e,
    sets: [
      ...e.sets.filter((s) => s.completed),
      ...plan.map((p) => ({ ...emptySet(p.attempt ? 'normal' : 'warmup'), weight: p.weight, reps: p.reps, repsRight: perSide ? p.reps : null })),
    ],
  }));
}

/**
 * Setzt das Gewicht eines Satzes. Mit `following` ziehen spätere offene Sätze mit,
 * die leer sind oder dasselbe Gewicht hatten – bewusst andere Sätze (Pyramide) bleiben.
 */
export function setWeight(list: ExerciseList, exKey: string, setKey: string, weight: number | null, following: boolean): ExerciseList {
  return mapExercise(list, exKey, (e) => {
    const at = e.sets.findIndex((s) => s.key === setKey);
    if (at < 0) return e;
    const old = e.sets[at];
    return {
      ...e,
      sets: e.sets.map((s, i) => {
        if (i === at) return { ...s, weight };
        const follows = following && i > at && !s.completed && s.type === old.type && (s.weight === null || s.weight === old.weight);
        return follows ? { ...s, weight } : s;
      }),
    };
  });
}

/** „Vorher“-Werte je Satz: n-ter Aufwärmsatz ↔ n-ter Aufwärmsatz, n-ter Arbeitssatz ↔ n-ter Arbeitssatz. */
export function alignPrevious<P extends { type: DraftSet['type'] }>(sets: Pick<DraftSet, 'type'>[], previous: P[] | undefined): (P | null)[] {
  const warm = previous?.filter((p) => p.type === 'warmup') ?? [];
  const work = previous?.filter((p) => p.type !== 'warmup') ?? [];
  let w = 0;
  let n = 0;
  return sets.map((s) => (s.type === 'warmup' ? warm[w++] : work[n++]) ?? null);
}

export function patchExercise(
  list: ExerciseList,
  exKey: string,
  patch: Partial<Pick<DraftExercise, 'note' | 'restSeconds' | 'interval'>>,
): ExerciseList {
  return mapExercise(list, exKey, (e) => ({ ...e, ...patch }));
}

/** Neuer Satz übernimmt die Werte des letzten Satzes (aber nicht den Status). */
export function addSet(list: ExerciseList, exKey: string): ExerciseList {
  return mapExercise(list, exKey, (e) => {
    const last = e.sets[e.sets.length - 1];
    const s = emptySet(last?.type === 'warmup' ? 'normal' : (last?.type ?? 'normal'));
    if (last) {
      const { weight, reps, repsRight, duration, distance } = withoutSetTime(last);
      Object.assign(s, { weight, reps, repsRight, duration, distance });
    }
    return { ...e, sets: [...e.sets, s] };
  });
}

export function removeSet(list: ExerciseList, exKey: string, setKey: string): ExerciseList {
  return mapExercise(list, exKey, (e) => ({ ...e, sets: e.sets.filter((s) => s.key !== setKey) }));
}

export function patchSet(list: ExerciseList, exKey: string, setKey: string, patch: Partial<DraftSet>): ExerciseList {
  return mapExercise(list, exKey, (e) => ({
    ...e,
    sets: e.sets.map((s) => (s.key === setKey ? { ...s, ...patch } : s)),
  }));
}

/**
 * Hakt einen Satz ab bzw. wieder auf. Leere Felder werden beim Abhaken aus `fallback`
 * (Werte vom letzten Mal) übernommen. Gibt null zurück, wenn der Satz danach keine Werte hat.
 */
export function toggleSetComplete(
  list: ExerciseList,
  exKey: string,
  setKey: string,
  loggingType: LoggingType,
  fallback: SetValues | null,
): ExerciseList | null {
  const ex = list.find((e) => e.key === exKey);
  const set = ex?.sets.find((s) => s.key === setKey);
  if (!ex || !set) return list;
  if (set.completed) return patchSet(list, exKey, setKey, { completed: false });

  const filled: DraftSet = { ...set };
  if (fallback) {
    for (const f of fieldsFor(loggingType)) {
      if (filled[f] === null) filled[f] = fallback[f];
    }
  }
  if (!hasValues(filled, loggingType)) return null;
  return patchSet(list, exKey, setKey, { ...filled, completed: true });
}

/** Ergebnis eines Intervall-Blocks als Sätze eintragen. */
export function applyIntervalResult(
  list: ExerciseList,
  exKey: string,
  config: IntervalConfig,
  result: { totalReps: number | null },
): ExerciseList {
  return mapExercise(list, exKey, (e) => {
    const weight = e.sets.find((s) => s.weight !== null)?.weight ?? null;
    const done = e.sets.filter((s) => s.completed);
    let newSets: DraftSet[] = [];
    if (config.mode === 'emom') {
      newSets = Array.from({ length: config.minutes }, () => ({
        ...emptySet(),
        weight,
        reps: config.repsPerMinute,
        duration: config.repsPerMinute ? null : 60,
        completed: true,
      }));
    } else if (config.mode === 'amrap') {
      newSets = [{ ...emptySet(), weight, reps: result.totalReps, duration: config.minutes * 60, completed: true }];
    } else {
      newSets = Array.from({ length: config.rounds }, () => ({
        ...emptySet(),
        weight,
        duration: config.workSeconds,
        completed: true,
      }));
      if (result.totalReps && newSets.length > 0) {
        // Gesamtwiederholungen gleichmäßig verteilen (Rest auf die ersten Runden).
        const base = Math.floor(result.totalReps / newSets.length);
        let rest = result.totalReps - base * newSets.length;
        newSets = newSets.map((s) => ({ ...s, reps: base + (rest-- > 0 ? 1 : 0) }));
      }
    }
    return { ...e, sets: [...done, ...newSets] };
  });
}
