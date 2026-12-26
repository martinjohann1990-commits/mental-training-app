import { create } from 'zustand';

import { type MuscleGoals, parseMuscleGoals } from '@/domain/muscle-goals';
import { readAllSettings, writeSetting } from '@/db/repo/settings';

export type Unit = 'kg' | 'lbs';
export type ThemePreference = 'dark' | 'light' | 'system';
export type AppLockMode = 'off' | 'photos' | 'app';

type SettingsState = {
  loaded: boolean;
  unit: Unit;
  theme: ThemePreference;
  activeProfileId: string;
  appLock: AppLockMode;
  restSound: boolean;
  /** Pause (Sekunden) für neu hinzugefügte Übungen. */
  defaultRest: number;
  /** Letzte Wahl: neue Gewichte/Wdh. nach dem Workout in die Routine übernehmen. */
  updateRoutineValues: boolean;
  /** Beim Start einer Routine die Gewichte vom letzten Mal eintragen. */
  prefillLast: boolean;
  /** Eingeklappte Ordner auf der Startseite ('none' = ohne Ordner). */
  collapsedFolders: string[];
  /** Arbeitssätze pro Woche je Muskelgruppe. */
  muscleGoals: MuscleGoals;
  load: () => Promise<void>;
  setUnit: (unit: Unit) => void;
  setTheme: (theme: ThemePreference) => void;
  setActiveProfileId: (id: string) => void;
  setAppLock: (mode: AppLockMode) => void;
  setRestSound: (on: boolean) => void;
  setDefaultRest: (seconds: number) => void;
  setUpdateRoutineValues: (on: boolean) => void;
  setPrefillLast: (on: boolean) => void;
  toggleFolder: (id: string) => void;
  setMuscleGoals: (goals: MuscleGoals) => void;
};

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

export const useSettings = create<SettingsState>((set, get) => ({
  loaded: false,
  unit: 'kg',
  theme: 'dark',
  activeProfileId: 'home',
  appLock: 'photos',
  restSound: true,
  defaultRest: 90,
  updateRoutineValues: false,
  prefillLast: true,
  collapsedFolders: [],
  muscleGoals: {},
  load: async () => {
    const s = await readAllSettings();
    set({
      loaded: true,
      unit: pick(s.unit, ['kg', 'lbs'] as const, 'kg'),
      theme: pick(s.theme, ['dark', 'light', 'system'] as const, 'dark'),
      activeProfileId: typeof s.activeProfileId === 'string' ? s.activeProfileId : 'home',
      appLock: pick(s.appLock, ['off', 'photos', 'app'] as const, 'photos'),
      restSound: s.restSound !== false,
      defaultRest: typeof s.defaultRest === 'number' && s.defaultRest >= 0 ? s.defaultRest : 90,
      updateRoutineValues: s.updateRoutineValues === true,
      prefillLast: s.prefillLast !== false,
      collapsedFolders: Array.isArray(s.collapsedFolders) ? s.collapsedFolders.filter((f): f is string => typeof f === 'string') : [],
      muscleGoals: parseMuscleGoals(s.muscleGoals),
    });
  },
  setUnit: (unit) => {
    set({ unit });
    void writeSetting('unit', unit);
  },
  setTheme: (theme) => {
    set({ theme });
    void writeSetting('theme', theme);
  },
  setActiveProfileId: (activeProfileId) => {
    set({ activeProfileId });
    void writeSetting('activeProfileId', activeProfileId);
  },
  setAppLock: (appLock) => {
    set({ appLock });
    void writeSetting('appLock', appLock);
  },
  setRestSound: (restSound) => {
    set({ restSound });
    void writeSetting('restSound', restSound);
  },
  setDefaultRest: (defaultRest) => {
    set({ defaultRest });
    void writeSetting('defaultRest', defaultRest);
  },
  setPrefillLast: (prefillLast) => {
    set({ prefillLast });
    void writeSetting('prefillLast', prefillLast);
  },
  toggleFolder: (id) => {
    const closed = get().collapsedFolders;
    const collapsedFolders = closed.includes(id) ? closed.filter((f) => f !== id) : [...closed, id];
    set({ collapsedFolders });
    void writeSetting('collapsedFolders', collapsedFolders);
  },
  setMuscleGoals: (muscleGoals) => {
    set({ muscleGoals });
    void writeSetting('muscleGoals', muscleGoals);
  },
  setUpdateRoutineValues: (updateRoutineValues) => {
    set({ updateRoutineValues });
    void writeSetting('updateRoutineValues', updateRoutineValues);
  },
}));
