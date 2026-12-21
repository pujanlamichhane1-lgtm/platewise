/**
 * Supabase connection (optional for now).
 *
 * The app runs fully on the phone until you add your Supabase keys to a file
 * called `.env.local` (see README, "Part 3"). Until then `supabase` is null and
 * the app uses on-device storage only.
 *
 * Only the *anon* (public) key belongs here. Secret keys and AI keys must live
 * in Supabase Edge Functions, never inside the app.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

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
