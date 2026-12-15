/**
 * dataExport.ts — a copy of everything Redy holds about the signed-in user.
 *
 * Reads the user's own rows (row level security keeps each query to their own
 * data) and opens the phone's share sheet with the result as JSON, so they can
 * save it to Files, email it or copy it.
 */

import { Share } from 'react-native';

import { supabase } from './supabase';

const BY_USER_ID = [
  'food_logs', 'workout_logs', 'workout_templates', 'recovery_logs',
  'xp_logs', 'exercise_favorites', 'custom_exercises', 'weight_logs',
] as const;

/** Throws an Error with a user-friendly message if the data could not be read. */
export async function exportMyData(userId: string, email: string | undefined): Promise<void> {
  const out: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    account: { id: userId, email: email ?? null },
  };

  const profile = await supabase.from('profiles').select('*').eq('id', userId);
  if (profile.error) throw new Error("Couldn't read your data. Check your connection and try again.");
  out.profile = profile.data?.[0] ?? null;

  for (const table of BY_USER_ID) {
    const { data, error } = await supabase.from(table).select('*').eq('user_id', userId);
    if (error) throw new Error("Couldn't read your data. Check your connection and try again.");
    out[table] = data ?? [];
  }

  const friends = await supabase.from('friendships').select('*');
  out.friendships = friends.error ? [] : friends.data ?? [];

  await Share.share({
    title: 'My Redy data',
    message: JSON.stringify(out, null, 2),
  });
}
