import { create } from 'zustand';

type Snack = { id: number; text: string; actionLabel?: string; onAction?: () => void };

type SnackbarState = { snack: Snack | null; show: (s: Omit<Snack, 'id'>) => void; hide: () => void };

let nextId = 1;

/** Kurze Rückmeldung am unteren Rand, optional mit Aktion (z. B. „Rückgängig“). */
export const useSnackbar = create<SnackbarState>((set) => ({
  snack: null,
  show: (s) => set({ snack: { ...s, id: nextId++ } }),
  hide: () => set({ snack: null }),
}));

export const showSnack = (text: string, action?: { label: string; onPress: () => void }) =>
  useSnackbar.getState().show({ text, actionLabel: action?.label, onAction: action?.onPress });
