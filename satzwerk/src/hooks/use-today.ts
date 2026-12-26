import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { dayKey } from '@/domain/body';

/**
 * Zeitpunkt „jetzt“ für Tages- und Wochenansichten. Die Tabs bleiben im Speicher, deshalb wird beim
 * Zurückkehren in die App geprüft, ob inzwischen ein neuer Tag begonnen hat.
 */
export function useToday(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const t = Date.now();
      setNow((prev) => (dayKey(prev) === dayKey(t) ? prev : t));
    });
    return () => sub.remove();
  }, []);
  return now;
}
