import { BUILTIN_EXERCISES } from '@/data/exercises';
import { FINISHERS, LIBRARY_BLOCKS, LIBRARY_PROGRAMS, LIBRARY_WORKOUTS, libraryBlock, libraryWorkout, WARMUPS } from '@/data/library';
import { defaultEquipmentConfig } from '@/domain/equipment';
import { buildParts, describeAmount, EMPTY_LIBRARY_FILTER, isBlockPart, matchesLibraryFilter, requiredEquipment, withWeights, workoutParts } from '@/domain/library';
import { estimateMinutes } from '@/domain/routine-plan';
import { hasValues } from '@/domain/workout';

const byId = new Map(BUILTIN_EXERCISES.map((e) => [e.id, e]));
const typeOf = (id: string) => byId.get(id)!.loggingType;
const equipmentOf = (id: string) => byId.get(id)!.equipment;
const items = [...LIBRARY_BLOCKS.map((b) => ({ ...b, all: [b] })), ...LIBRARY_WORKOUTS.map((w) => ({ ...w, all: workoutParts(w, libraryBlock) }))];

it('IDs sind eindeutig, Verweise gibt es', () => {
  const ids = items.map((i) => i.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const w of LIBRARY_WORKOUTS) for (const ref of [w.warmup, w.finisher, w.cooldown]) if (ref) expect(libraryBlock(ref)).toBeDefined();
  for (const p of LIBRARY_PROGRAMS) p.workouts.forEach((id) => expect(libraryWorkout(id)).toBeDefined());
});

describe.each(items.map((i) => [i.id, i] as const))('%s', (_id, item) => {
  it('nutzt nur vorhandene Übungen und ergibt abhakbare Sätze', () => {
    for (const p of item.all) for (const [id] of p.entries) expect(byId.has(id)).toBe(true);
    const list = buildParts(item.all, typeOf);
    expect(list.length).toBeGreaterThan(0);
    for (const e of list) {
      expect(e.sets.length).toBeGreaterThan(0);
      for (const s of e.sets) expect([e.exerciseId, hasValues(s, typeOf(e.exerciseId))]).toEqual([e.exerciseId, true]);
    }
    for (const p of item.all) for (const entry of p.entries) expect(describeAmount(entry, typeOf(entry[0]), isBlockPart(p) ? p.timer : null)).not.toBe('');
  });
  it('Carries und Cardio haben eine Einheit', () => {
    for (const p of item.all)
      for (const [id, amount] of p.entries) if (['cardio', 'weight_duration_distance'].includes(typeOf(id))) expect(typeof amount).not.toBe('number');
  });
  it('Rampe passt zur Satzanzahl, Dauerangabe ist plausibel', () => {
    for (const p of item.all) if (!isBlockPart(p) && p.ramp) expect(p.ramp).toHaveLength(p.sets);
    for (const p of item.all) if (isBlockPart(p) && p.id !== 'main' && (p.timer?.mode === 'amrap' || p.timer?.mode === 'emom')) expect(p.minutes).toBe(p.timer.minutes);
    const estimate = estimateMinutes(buildParts(item.all, typeOf));
    if (estimate !== null && item.minutes >= 20) expect(Math.abs(estimate - item.minutes)).toBeLessThanOrEqual(15);
  });
});

it('Kettlebell, Rudern und gerätefrei sind gut vertreten', () => {
  const needs = (i: (typeof items)[number], g: string) => (requiredEquipment(i.all, equipmentOf) as string[]).includes(g);
  const workouts = items.filter((i) => libraryWorkout(i.id));
  expect(workouts.filter((w) => needs(w, 'kettlebell')).length).toBeGreaterThanOrEqual(12);
  expect(workouts.filter((w) => needs(w, 'rower')).length).toBeGreaterThanOrEqual(5);
  expect(FINISHERS.filter((b) => needs({ ...b, all: [b] }, 'kettlebell')).length).toBeGreaterThanOrEqual(5);
  expect(WARMUPS.length).toBeGreaterThanOrEqual(8);
});

it('Warm-ups zählen als Aufwärmsätze, Finisher als Arbeit; Zirkel sind verbunden', () => {
  const list = buildParts([libraryBlock('wu_full')!, libraryBlock('fi_kb_ladder')!], typeOf);
  expect(list[0]).toMatchObject({ supersetGroup: null, block: { kind: 'warmup' } });
  expect(list[0].sets[0].type).toBe('warmup');
  expect(list.at(-1)).toMatchObject({ supersetGroup: 1, block: { kind: 'finisher' } });
  expect(list.at(-1)!.sets[0].type).toBe('normal');
});

it('trägt nur bekannte Gewichte ein', () => {
  const list = withWeights(buildParts([libraryBlock('fi_kb_ladder')!], typeOf), (id) => (id === 'kb_swing' ? 24 : null));
  expect(list.map((e) => e.sets[0].weight)).toEqual([24, null, null]);
});

it('filtert nach Equipment, Dauer und Level', () => {
  const home = { ...defaultEquipmentConfig('home'), available: ['kettlebell' as const] };
  const i = { minutes: 30, level: 2 as const };
  expect(matchesLibraryFilter(i, ['kettlebell'], EMPTY_LIBRARY_FILTER, home)).toBe(true);
  expect(matchesLibraryFilter(i, ['rower'], EMPTY_LIBRARY_FILTER, home)).toBe(false);
  expect(matchesLibraryFilter(i, ['rower'], { ...EMPTY_LIBRARY_FILTER, onlyAvailable: false }, home)).toBe(true);
  expect(matchesLibraryFilter(i, [], { ...EMPTY_LIBRARY_FILTER, gear: 'bodyweight' }, home)).toBe(true);
  expect(matchesLibraryFilter(i, [], { ...EMPTY_LIBRARY_FILTER, maxMinutes: 20 }, home)).toBe(false);
  expect(matchesLibraryFilter(i, [], { ...EMPTY_LIBRARY_FILTER, level: 1 }, home)).toBe(false);
});
