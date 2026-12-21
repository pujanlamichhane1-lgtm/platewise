/**
 * App state: the user's profile and food diary.
 *
 * For now everything is saved on the phone with AsyncStorage, so the app works
 * without any accounts or servers. Once Supabase is set up (see README), the
 * same shapes are saved to the `profiles` and `diary_entries` tables.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { EnergyUnit } from '@/lib/energy';
import type { Food, FoodSource } from '@/lib/foods';
import { nutrientsFor } from '@/lib/foods';
import type { ActivityLevel, DailyTargets, Goal, Sex } from '@/lib/targets';

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export interface Profile {
  energyUnit: EnergyUnit;
  weightUnit: 'kg' | 'lb';
  heightUnit: 'cm' | 'ft';
  sex: Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  goal: Goal;
  targets: DailyTargets;
}

/**
 * One logged food. The nutrition values are a *snapshot* taken when it was
 * logged, so later changes to the food database never rewrite history.
 */
export interface DiaryEntry {
  id: string;
  /** Local calendar date, YYYY-MM-DD */
  date: string;
  meal: Meal;
  foodName: string;
  brand?: string;
  source: FoodSource;
  sourceId: string;
  barcode?: string;
  grams: number;
  energyKj: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  /** verified = from a curated database; estimated = anything else (community data, AI, user) */
  dataQuality: 'verified' | 'estimated';
  loggedAt: string;
}

const PROFILE_KEY = 'platewise.profile.v1';
const DIARY_KEY = 'platewise.diary.v1';

export function localDateString(d = new Date()): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

interface AppState {
  loaded: boolean;
  profile: Profile | null;
  diary: DiaryEntry[];
  /** Food picked on the search screen, waiting for the amount to be chosen. */
  pendingFood: Food | null;
  saveProfile: (p: Profile) => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  setPendingFood: (f: Food | null) => void;
  logFood: (food: Food, grams: number, meal: Meal, date?: string) => Promise<void>;
  removeEntry: (id: string) => Promise<void>;
  deleteAllLocalData: () => Promise<void>;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [diary, setDiary] = useState<DiaryEntry[]>([]);
  const [pendingFood, setPendingFood] = useState<Food | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [p, d] = await AsyncStorage.multiGet([PROFILE_KEY, DIARY_KEY]);
        if (p[1]) setProfile(JSON.parse(p[1]));
        if (d[1]) setDiary(JSON.parse(d[1]));
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const saveProfile = useCallback(async (p: Profile) => {
    setProfile(p);
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  }, []);

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      if (!profile) return;
      await saveProfile({ ...profile, ...patch });
    },
    [profile, saveProfile],
  );

  const persistDiary = useCallback(async (next: DiaryEntry[]) => {
    setDiary(next);
    await AsyncStorage.setItem(DIARY_KEY, JSON.stringify(next));
  }, []);

  const logFood = useCallback(
    async (food: Food, grams: number, meal: Meal, date = localDateString()) => {
      const n = nutrientsFor(food, grams);
      const entry: DiaryEntry = {
        id: newId(),
        date,
        meal,
        foodName: food.name,
        brand: food.brand,
        source: food.source,
        sourceId: food.sourceId,
        barcode: food.barcode,
        grams,
        energyKj: n.energyKj,
        proteinG: n.proteinG,
        carbsG: n.carbsG,
        fatG: n.fatG,
        fiberG: n.fiberG,
        dataQuality: food.verified ? 'verified' : 'estimated',
        loggedAt: new Date().toISOString(),
      };
      await persistDiary([...diary, entry]);
    },
    [diary, persistDiary],
  );

  const removeEntry = useCallback(
    async (id: string) => persistDiary(diary.filter((e) => e.id !== id)),
    [diary, persistDiary],
  );

  const deleteAllLocalData = useCallback(async () => {
    await AsyncStorage.multiRemove([PROFILE_KEY, DIARY_KEY]);
    setProfile(null);
    setDiary([]);
    setPendingFood(null);
  }, []);

  const value = useMemo<AppState>(
    () => ({ loaded, profile, diary, pendingFood, saveProfile, updateProfile, setPendingFood, logFood, removeEntry, deleteAllLocalData }),
    [loaded, profile, diary, pendingFood, saveProfile, updateProfile, logFood, removeEntry, deleteAllLocalData],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
