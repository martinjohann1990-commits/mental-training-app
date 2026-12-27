import { useCallback, useMemo } from 'react';

import type { EquipmentRef } from '@/domain/catalog';
import type { WeightRule } from '@/domain/strength';
import { weightRuleFor } from '@/domain/weight-rule';

import { useActiveEquipment } from './use-equipment';
import { useEquipmentCatalog } from './use-equipment-catalog';

/** Liefert je Übung (über deren Geräte) die einstellbaren Gewichte aus dem aktiven Equipment-Profil. */
export function useWeightRules(): (equipment: EquipmentRef[]) => WeightRule {
  const config = useActiveEquipment()?.config;
  const { custom } = useEquipmentCatalog();
  const customWeights = useMemo(() => new Map(custom.map((c) => [`custom:${c.id}`, c.weights])), [custom]);
  return useCallback((equipment) => weightRuleFor(equipment, config, customWeights), [config, customWeights]);
}
