import { useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';

import { confirmAction } from '@/lib/confirm';

/**
 * Warnt beim Verlassen mit ungespeicherten Änderungen.
 * Der Rückgabewert verlässt den Screen bewusst ohne Rückfrage (nach Speichern/Löschen).
 */
export function useUnsavedGuard(dirty: boolean): (leave: () => void) => void {
  const navigation = useNavigation();
  const [leaving, setLeaving] = useState<(() => void) | null>(null);

  usePreventRemove(dirty && !leaving, ({ data }) => {
    confirmAction('Änderungen verwerfen?', 'Du hast ungespeicherte Änderungen.', 'Verwerfen', () => setLeaving(() => () => navigation.dispatch(data.action)));
  });
  // Erst navigieren, wenn die Sperre oben aufgehoben ist.
  useEffect(() => leaving?.(), [leaving]);

  return (leave) => setLeaving(() => leave);
}
