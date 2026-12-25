/**
 * dataExport.ts — a copy of the data Redy holds about the signed-in user.
 *
 * Reads the user's own rows, writes them to a temporary JSON file and opens the
 * phone's share sheet with it, so they can save it to Files or email it. A file
 * rather than a text message: Android caps shared text at about 1 MB.
 */

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { isMissingMigration } from './social';
import { supabase } from './supabase';

/** PostgREST returns at most 1,000 rows per request. */
const PAGE = 1000;

const readError = () => new Error("Couldn't read your data. Check your connection and try again.");

/** Every row of `table` that matches `filter`, fetched a page at a time. */
async function allRows(table: string, filter: string | null, order: string[]): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from(table).select('*');
    if (filter) query = query.or(filter);
    for (const column of order) query = query.order(column);
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) {
      // A feature whose migration hasn't been run holds no data
      if (isMissingMigration(error)) return [];
      throw readError();
    }
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

/** Throws an Error with a user-friendly message if the data could not be exported. */
export async function exportMyData(userId: string, email: string | undefined): Promise<void> {
  const own = (column: string) => `${column}.eq.${userId}`;
  const tables: [string, string | null, string[]][] = [
    ['profiles', own('id'), ['id']],
    ['food_logs', own('user_id'), ['id']],
    ['workout_logs', own('user_id'), ['id']],
    ['workout_stories', own('user_id'), ['workout_log_id']],
    ['workout_templates', own('user_id'), ['id']],
    ['recovery_logs', own('user_id'), ['id']],
    ['xp_logs', own('user_id'), ['id']],
    ['exercise_favorites', own('user_id'), ['id']],
    ['custom_exercises', own('user_id'), ['id']],
    ['weight_logs', own('user_id'), ['id']],
    ['friendships', `${own('requester_id')},${own('addressee_id')}`, ['id']],
    ['linkup_sessions', own('host_id'), ['id']],
    ['linkup_members', own('user_id'), ['session_id']],
    ['linkup_events', own('user_id'), ['id']],
    ['linkup_invites', `${own('from_id')},${own('to_id')}`, ['id']],
    ['user_blocks', own('blocker_id'), ['blocked_id']],
  ];

  const results = await Promise.all(tables.map(([table, filter, order]) => allRows(table, filter, order)));
  const out: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    account: { id: userId, email: email ?? null },
  };
  tables.forEach(([table], i) => { out[table] = results[i]; });

  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing files isn't available on this device.");

  const file = new File(Paths.cache, 'redy-data.json');
  try {
    file.create({ overwrite: true });
    await file.write(JSON.stringify(out, null, 2));
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'My Redy data' });
  } finally {
    // Android may still be reading the file when this returns; the cache is cleared by the system
    if (file.exists && process.env.EXPO_OS === 'ios') file.delete();
  }
}
