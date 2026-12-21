/**
 * Supabase connection and the cloud calls the app makes.
 *
 * The app works fully on the phone until you add your Supabase keys to a file
 * called `.env.local` (see README, "Part 3"). Until then `supabase` is null,
 * there is no sign-in button, and everything stays on the device.
 *
 * Only the *anon* (public) key belongs here. Secret keys and AI keys must live
 * in Supabase Edge Functions, never inside the app.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getCalendars, getLocales } from 'expo-localization';
import { AppState, Platform } from 'react-native';

import {
  entryToRow,
  profileToRow,
  rowToEntry,
  rowToProfile,
  type DiaryEntry,
  type DiaryRow,
  type Profile,
  type ProfileRow,
} from './cloud-mapping';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

export const isCloudConfigured = supabase !== null;

// Keep the sign-in fresh only while the app is open, as Supabase recommends for mobile.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

function client(): SupabaseClient {
  if (!supabase) throw new Error('Supabase is not set up. See README Part 3.');
  return supabase;
}

/* ---------------------------- Sign-in ---------------------------- */

/** Email the person a one-time sign-in code. Creates the account if it's new. */
export async function sendSignInCode(email: string): Promise<void> {
  const { error } = await client().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
  if (error) throw error;
}

/** Check the code from the email. Returns the signed-in user's id. */
export async function verifySignInCode(email: string, code: string): Promise<string> {
  const { data, error } = await client().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
  if (error) throw error;
  if (!data.user) throw new Error('Sign-in failed');
  return data.user.id;
}

export async function signOutCloud(): Promise<void> {
  if (supabase) await supabase.auth.signOut();
}

/**
 * Permanently delete the signed-in user's account and all their data.
 * Calls the `delete_my_account` database function from the migration.
 */
export async function deleteCloudAccount(): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut();
}

/* ----------------------------- Sync ------------------------------ */

const PROFILE_COLUMNS =
  'energy_unit, weight_unit, height_unit, sex, birth_year, height_cm, activity, goal, target_energy_kj, target_protein_g, target_carbs_g, target_fat_g, onboarded_at';

/** How far back to download diary entries when signing in on a phone. */
const DIARY_HISTORY_DAYS = 400;
const PAGE_SIZE = 1000;

export interface CloudSnapshot {
  profile: Profile | null;
  diary: DiaryEntry[];
}

export async function downloadEverything(): Promise<CloudSnapshot> {
  const sb = client();

  const [{ data: profileRow, error: pErr }, { data: weights, error: wErr }] = await Promise.all([
    sb.from('profiles').select(PROFILE_COLUMNS).maybeSingle<ProfileRow>(),
    sb.from('weight_logs').select('weight_kg').order('log_date', { ascending: false }).limit(1),
  ]);
  if (pErr) throw pErr;
  if (wErr) throw wErr;
  const latestWeight = weights && weights.length > 0 ? Number(weights[0].weight_kg) : null;

  const since = new Date(Date.now() - DIARY_HISTORY_DAYS * 86_400_000).toISOString().slice(0, 10);
  const rows: DiaryRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await sb
      .from('diary_entries')
      .select('id, user_id, entry_date, meal, method, food_name, brand, source, source_id, barcode, grams, energy_kj, protein_g, carbs_g, fat_g, fiber_g, data_quality, created_at')
      .gte('entry_date', since)
      .order('created_at', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data as DiaryRow[]));
    if (!data || data.length < PAGE_SIZE) break;
  }

  return {
    profile: profileRow ? rowToProfile(profileRow, latestWeight) : null,
    diary: rows.map(rowToEntry),
  };
}

export async function uploadProfile(userId: string, profile: Profile): Promise<void> {
  const sb = client();
  const locale = getLocales()[0];
  const row: ProfileRow = {
    ...profileToRow(profile),
    region_code: locale?.regionCode ?? null,
    timezone: getCalendars()[0]?.timeZone ?? null,
  };
  // The profile row is created automatically at sign-up, so this is an update.
  const { error } = await sb.from('profiles').update(row).eq('id', userId);
  if (error) throw error;

  // Weight lives in the weight log: one value per day.
  const today = new Date();
  const logDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const { error: wErr } = await sb
    .from('weight_logs')
    .upsert({ user_id: userId, log_date: logDate, weight_kg: Math.round(profile.weightKg * 100) / 100 }, { onConflict: 'user_id,log_date' });
  if (wErr) throw wErr;
}

export async function uploadEntries(userId: string, entries: DiaryEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const { error } = await client()
    .from('diary_entries')
    .upsert(entries.map((e) => entryToRow(e, userId)), { onConflict: 'id' });
  if (error) throw error;
}

export async function deleteEntries(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await client().from('diary_entries').delete().in('id', ids);
  if (error) throw error;
}
