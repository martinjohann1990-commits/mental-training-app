import { useCallback, useMemo } from 'react';

import type { EquipmentRef } from '@/domain/catalog';
import { barbellStep, dumbbellWeights } from '@/domain/equipment';
import { FREE_WEIGHT, type WeightRule } from '@/domain/strength';

import { useActiveEquipment } from './use-equipment';
import { useEquipmentCatalog } from './use-equipment-catalog';

/** Liefert je Übung (über deren Geräte) die einstellbaren Gewichte aus dem aktiven Equipment-Profil. */
export function useWeightRules(): (equipment: EquipmentRef[]) => WeightRule {
  const active = useActiveEquipment();
  const { byRef } = useEquipmentCatalog();
  const config = active?.config;
  const dumbbells = useMemo(() => (config ? dumbbellWeights(config.dumbbells) : []), [config]);

  return useCallback(
    (equipment) => {
      // Eigene Geräte mit hinterlegten Gewichten haben Vorrang.
      const custom = equipment.map((e) => byRef.get(e)).find((e) => e?.custom && e.weights.length > 0);
      if (custom) return { ...FREE_WEIGHT, options: custom.weights };
      if (!config) return FREE_WEIGHT;
      if (equipment.includes('barbell')) return { options: null, step: barbellStep(config), min: config.barbell.barWeight };
      if (equipment.includes('ez_bar')) return { options: null, step: barbellStep(config), min: config.ezBar.barWeight };
      if (equipment.includes('kettlebell') && config.kettlebells.length) return { ...FREE_WEIGHT, options: config.kettlebells };
      if (equipment.includes('dumbbell') && dumbbells.length) return { ...FREE_WEIGHT, options: dumbbells };
      return FREE_WEIGHT;
    },
    [byRef, config, dumbbells],
  );
}
