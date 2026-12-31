import { formatDistance, formatSpeed } from '@/domain/cardio';
import type { PRKind } from '@/domain/stats';
import { formatDuration, formatVolume, formatWeight, type Unit } from '@/domain/units';

/** `exerciseId` bestimmt bei Cardio die übliche Einheit (/500 m, /km, km/h). */
export function formatPRValue(kind: PRKind, value: number, unit: Unit, exerciseId: string): string {
  switch (kind) {
    case 'weight':
    case 'e1rm':
      return formatWeight(value, unit);
    case 'volume':
      return formatVolume(value, unit);
    case 'duration':
      return formatDuration(value);
    case 'distance':
      return formatDistance(value, exerciseId);
    case 'speed':
      return formatSpeed(value, exerciseId);
    case 'reps':
      return `${value} Wdh.`;
  }
}
