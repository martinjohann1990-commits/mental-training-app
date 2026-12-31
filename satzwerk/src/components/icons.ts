import { type Equipment, type EquipmentRef, isCustomEquipment, type Muscle } from '@/domain/catalog';

import type { BlockKind } from '@/domain/workout';

import type { IconName } from './ui';

export const EQUIPMENT_ICONS: Record<Equipment, IconName> = {
  barbell: 'weight-lifter',
  dumbbell: 'dumbbell',
  kettlebell: 'kettlebell',
  ez_bar: 'weight',
  bench: 'seat-flat',
  rack: 'gate',
  cable: 'cable-data',
  machine: 'cog-outline',
  rower: 'rowing',
  pullup_bar: 'minus',
  band: 'vector-curve',
  bodyweight: 'human-handsup',
};

export function equipmentIcon(ref: EquipmentRef): IconName {
  return isCustomEquipment(ref) ? 'toolbox-outline' : EQUIPMENT_ICONS[ref];
}

export function exerciseIcon(primary: Muscle, equipment: EquipmentRef[]): IconName {
  if (equipment.includes('rower')) return 'rowing';
  if (primary === 'cardio') return 'run';
  if (equipment.includes('kettlebell')) return 'kettlebell';
  if (equipment.length === 0) return 'human-handsup';
  return equipmentIcon(equipment[0]);
}

export const BLOCK_ICONS: Record<BlockKind, IconName> = {
  warmup: 'fire',
  main: 'refresh',
  finisher: 'lightning-bolt',
  cooldown: 'yoga',
};
