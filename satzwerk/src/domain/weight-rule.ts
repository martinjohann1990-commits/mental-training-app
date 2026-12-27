import type { EquipmentRef } from './catalog';
import { barbellStep, dumbbellWeights, type EquipmentConfig } from './equipment';
import { FREE_WEIGHT, type WeightRule } from './strength';

/** Einstellbare Gewichte einer Übung aus dem Equipment-Profil. `customWeights`: Gewichte eigener Geräte je Ref. */
export function weightRuleFor(equipment: EquipmentRef[], config: EquipmentConfig | null | undefined, customWeights: Map<string, number[]>): WeightRule {
  // Eigene Geräte mit hinterlegten Gewichten haben Vorrang.
  const custom = equipment.map((e) => customWeights.get(e)).find((w) => w?.length);
  if (custom) return { ...FREE_WEIGHT, options: custom };
  if (!config) return FREE_WEIGHT;
  if (equipment.includes('barbell')) return { options: null, step: barbellStep(config), min: config.barbell.barWeight };
  if (equipment.includes('ez_bar')) return { options: null, step: barbellStep(config), min: config.ezBar.barWeight };
  if (equipment.includes('kettlebell') && config.kettlebells.length) return { ...FREE_WEIGHT, options: config.kettlebells };
  if (equipment.includes('dumbbell')) {
    const dumbbells = dumbbellWeights(config.dumbbells);
    if (dumbbells.length) return { ...FREE_WEIGHT, options: dumbbells };
  }
  return FREE_WEIGHT;
}
