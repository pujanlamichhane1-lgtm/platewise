/**
 * App state: the user's profile and food diary, and cloud sync.
 *
 * The phone always keeps its own copy (AsyncStorage), so the app works with
 * no internet and without an account. When the person is signed in, every
 * change is also sent to Supabase, and changes from their other phones are
 * downloaded when the app opens or comes back to the front.
 *
 * How sync works, in plain terms:
 *   - A new diary entry is saved on the phone straight away, marked "not synced".
 *   - Sync uploads everything not synced, applies deletions, then downloads
 *     the account's diary and merges it with anything still waiting.
 *   - If there is no internet, nothing is lost; it tries again next time.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { isUuid, mergeDiary, type DiaryEntry, type Meal, type Profile } from '@/lib/cloud-mapping';
import type { Food } from '@/lib/foods';
import { nutrientsFor } from '@/lib/foods';
import {
  deleteCloudAccount,
  deleteEntries,
  downloadEverything,
  signOutCloud,
  supabase,
  uploadEntries,
  uploadProfile,
  verifySignInCode,
} from '@/lib/supabase';

export type { DiaryEntry, Meal, Profile } from '@/lib/cloud-mapping';
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'offline';

const PROFILE_KEY = 'platewise.profile.v1';
const DIARY_KEY = 'platewise.diary.v1';
const SYNC_KEY = 'platewise.sync.v1';

export function localDateString(d = new Date()): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

interface Data {
  profile: Profile | null;
  diary: DiaryEntry[];
  /** Ids deleted on this phone that the cloud doesn't know about yet. */
  pendingDeletes: string[];
  /** The profile changed on this phone and needs uploading. */
  profileDirty: boolean;
}

const EMPTY: Data = { profile: null, diary: [], pendingDeletes: [], profileDirty: false };

interface Account {
  id: string;
  email: string | null;
}

interface AppStateValue {
  loaded: boolean;
  profile: Profile | null;
  diary: DiaryEntry[];
  /** Signed-in email, or null when using the app without an account. */
  accountEmail: string | null;
  syncStatus: SyncStatus;
  /** Changes on this phone that haven't reached the cloud yet. */
  unsyncedCount: number;
  /** Food picked on the search screen, waiting for the amount to be chosen. */
  pendingFood: Food | null;
  saveProfile: (p: Profile) => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  setPendingFood: (f: Food | null) => void;
  logFood: (food: Food, grams: number, meal: Meal, date?: string) => Promise<void>;
  removeEntry: (id: string) => Promise<void>;
  /** Check an emailed code; on success, merges this phone's data with the account. */
  signIn: (email: string, code: string) => Promise<{ hasProfile: boolean }>;
  /** Sign out and remove this account's data from the phone. */
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  deleteAccountAndData: () => Promise<void>;
}

const AppContext = createContext<AppStateValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [data, setData] = useState<Data>(EMPTY);
  const [pendingFood, setPendingFood] = useState<Food | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('off');

  // Refs always hold the latest values, so async sync code never works on stale data.
  const dataRef = useRef<Data>(EMPTY);
  const accountRef = useRef<Account | null>(null);
  const syncing = useRef(false);
  const syncAgain = useRef(false);

  const commit = useCallback(async (next: Data) => {
    dataRef.current = next;
    setData(next);
    const { profile, diary, pendingDeletes, profileDirty } = next;
    await AsyncStorage.multiSet([
      [PROFILE_KEY, JSON.stringify(profile)],
      [DIARY_KEY, JSON.stringify(diary)],
      [SYNC_KEY, JSON.stringify({ pendingDeletes, profileDirty })],
    ]);
  }, []);

  const setAccountBoth = useCallback((a: Account | null) => {
    accountRef.current = a;
    setAccount(a);
    if (!a) setSyncStatus('off');
  }, []);

  /* ------------------------------ Sync ------------------------------ */

  const sync = useCallback(async () => {
    const acct = accountRef.current;
    if (!supabase || !acct) return;
    if (syncing.current) {
      syncAgain.current = true; // something changed mid-sync; run once more afterwards
      return;
    }
    syncing.current = true;
    setSyncStatus('syncing');
    try {
      do {
        syncAgain.current = false;
        const before = dataRef.current;
        const profileSent = before.profileDirty ? before.profile : null;
        const toUpload = before.diary.filter((e) => !e.synced);
        const toDelete = [...before.pendingDeletes];

        if (profileSent) await uploadProfile(acct.id, profileSent);
        await uploadEntries(acct.id, toUpload);
        await deleteEntries(toDelete);
        const cloud = await downloadEverything();

        // Re-read: the person may have logged something while we were uploading.
        const now = dataRef.current;
        const uploaded = new Set(toUpload.map((e) => e.id));
        const deleted = new Set(toDelete);
        const local = now.diary.map((e) => (uploaded.has(e.id) ? { ...e, synced: true } : e));
        const pendingDeletes = now.pendingDeletes.filter((id) => !deleted.has(id));
        const profileStillDirty = now.profileDirty && now.profile !== profileSent;

        await commit({
          diary: mergeDiary(cloud.diary, local, pendingDeletes),
          pendingDeletes,
          profileDirty: profileStillDirty,
          profile: profileStillDirty ? now.profile : (cloud.profile ?? now.profile),
        });
      } while (syncAgain.current);
      setSyncStatus('synced');
    } catch (e) {
      console.warn('Sync failed, will retry later', e);
      setSyncStatus('offline');
    } finally {
      syncing.current = false;
    }
  }, [commit]);

  /* ---------------------------- Start-up ---------------------------- */

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.multiGet([PROFILE_KEY, DIARY_KEY, SYNC_KEY]);
        const profile: Profile | null = stored[0][1] ? JSON.parse(stored[0][1]) : null;
        const rawDiary: DiaryEntry[] = stored[1][1] ? JSON.parse(stored[1][1]) : [];
        const syncState = stored[2][1] ? JSON.parse(stored[2][1]) : {};
        // Entries made before sync existed have short ids; give them proper ones so they can be uploaded.
        const diary = rawDiary.map((e) => (isUuid(e.id) ? e : { ...e, id: randomUUID(), synced: false }));
        await commit({
          profile,
          diary,
          pendingDeletes: syncState.pendingDeletes ?? [],
          profileDirty: syncState.profileDirty ?? false,
        });

        if (supabase) {
          const { data: s } = await supabase.auth.getSession();
          if (s.session) setAccountBoth({ id: s.session.user.id, email: s.session.user.email ?? null });
        }
      } finally {
        setLoaded(true);
      }
      sync();
    })();

    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') setAccountBoth(null);
      else if (session) setAccountBoth({ id: session.user.id, email: session.user.email ?? null });
    });
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') sync();
    });
    return () => {
      sub.subscription.unsubscribe();
      appState.remove();
    };
  }, [commit, setAccountBoth, sync]);

  /* ---------------------------- Actions ----------------------------- */

  const saveProfile = useCallback(
    async (p: Profile) => {
      await commit({ ...dataRef.current, profile: p, profileDirty: true });
      sync();
    },
    [commit, sync],
  );

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      const current = dataRef.current.profile;
      if (current) await saveProfile({ ...current, ...patch });
    },
    [saveProfile],
  );

  const logFood = useCallback(
    async (food: Food, grams: number, meal: Meal, date = localDateString()) => {
      const n = nutrientsFor(food, grams);
      const entry: DiaryEntry = {
        id: randomUUID(),
        date,
        meal,
        method: food.barcode ? 'barcode' : 'search',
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
        synced: false,
      };
      const d = dataRef.current;
      await commit({ ...d, diary: [...d.diary, entry] });
      sync();
    },
    [commit, sync],
  );

  const removeEntry = useCallback(
    async (id: string) => {
      const d = dataRef.current;
      const entry = d.diary.find((e) => e.id === id);
      await commit({
        ...d,
        diary: d.diary.filter((e) => e.id !== id),
        // Tell the cloud about it unless it never got there. (Deleting a row that isn't there is harmless.)
        pendingDeletes: entry && accountRef.current ? [...d.pendingDeletes, id] : d.pendingDeletes,
      });
      sync();
    },
    [commit, sync],
  );

  const signIn = useCallback(
    async (email: string, code: string) => {
      const userId = await verifySignInCode(email, code);
      setAccountBoth({ id: userId, email });
      // If this account has never been set up, this phone's profile becomes the account's profile.
      // If it has, the account's profile wins and this phone's diary is added to it.
      const cloud = await downloadEverything();
      const d = dataRef.current;
      await commit({
        ...d,
        profile: cloud.profile ?? d.profile,
        profileDirty: !cloud.profile && d.profile !== null,
        diary: d.diary.map((e) => ({ ...e, synced: false })),
      });
      await sync();
      return { hasProfile: dataRef.current.profile !== null };
    },
    [commit, setAccountBoth, sync],
  );

  const clearPhone = useCallback(async () => {
    await AsyncStorage.multiRemove([PROFILE_KEY, DIARY_KEY, SYNC_KEY]);
    dataRef.current = EMPTY;
    setData(EMPTY);
    setPendingFood(null);
  }, []);

  const signOut = useCallback(async () => {
    await signOutCloud();
    setAccountBoth(null);
    await clearPhone();
  }, [clearPhone, setAccountBoth]);

  const deleteAccountAndData = useCallback(async () => {
    await deleteCloudAccount();
    setAccountBoth(null);
    await clearPhone();
  }, [clearPhone, setAccountBoth]);

  const unsyncedCount = account
    ? data.diary.filter((e) => !e.synced).length + data.pendingDeletes.length + (data.profileDirty ? 1 : 0)
    : 0;

  const value = useMemo<AppStateValue>(
    () => ({
      loaded,
      profile: data.profile,
      diary: data.diary,
      accountEmail: account ? (account.email ?? 'your account') : null,
      syncStatus,
      unsyncedCount,
      pendingFood,
      saveProfile,
      updateProfile,
      setPendingFood,
      logFood,
      removeEntry,
      signIn,
      signOut,
      syncNow: sync,
      deleteAccountAndData,
    }),
    [loaded, data, account, syncStatus, unsyncedCount, pendingFood, saveProfile, updateProfile, logFood, removeEntry, signIn, signOut, sync, deleteAccountAndData],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppStateValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
