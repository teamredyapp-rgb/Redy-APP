// delete-account — Supabase Edge Function
//
// Permanently deletes the signed-in user's account and everything tied to it.
// Only the caller's own account can be deleted: the user id comes from their
// sign-in token, never from the request body.
//
// profiles.id is not a foreign key to auth.users, and workout_templates and
// custom_exercises have no foreign key at all, so deleting the auth user alone
// would leave data behind. Everything is removed explicitly here, then the
// auth user. Running it twice is safe.
//
// Needs the SUPABASE_SERVICE_ROLE_KEY secret, which Supabase provides to Edge
// Functions automatically. It never leaves the server.

import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// Tables keyed by user_id. Children of profiles (food_logs, workout_logs,
// recovery_logs, xp_logs, exercise_favorites, weight_logs, linkup_*) also
// cascade from the profile row; they are listed so nothing depends on that.
const USER_TABLES = [
  'linkup_events', 'linkup_members', 'food_logs', 'workout_logs', 'recovery_logs',
  'xp_logs', 'exercise_favorites', 'weight_logs', 'workout_templates', 'custom_exercises',
] as const;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // ── Who is asking: only the signed-in user ──────────────────────────────
  const authHeader = req.headers.get('Authorization') ?? '';
  const asUser = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return json({ error: 'Please sign in again to delete your account.' }, 401);

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const uid = user.id;

  try {
    for (const table of USER_TABLES) {
      const { error } = await admin.from(table).delete().eq('user_id', uid);
      if (error) throw new Error(`${table}: ${error.message}`);
    }

    // Link Up sessions this user hosted (members, events and invites cascade)
    const hosted = await admin.from('linkup_sessions').delete().eq('host_id', uid);
    if (hosted.error) throw new Error(`linkup_sessions: ${hosted.error.message}`);

    // Invites sent or received, and friendships in either direction
    for (const [table, columns] of [
      ['linkup_invites', ['from_id', 'to_id']],
      ['friendships', ['requester_id', 'addressee_id']],
      ['user_blocks', ['blocker_id', 'blocked_id']],
      ['user_reports', ['reporter_id', 'reported_id']],
    ] as const) {
      for (const column of columns) {
        const { error } = await admin.from(table).delete().eq(column, uid);
        if (error) throw new Error(`${table}: ${error.message}`);
      }
    }

    const profile = await admin.from('profiles').delete().eq('id', uid);
    if (profile.error) throw new Error(`profiles: ${profile.error.message}`);

    const { error: authError } = await admin.auth.admin.deleteUser(uid);
    if (authError) throw new Error(`auth: ${authError.message}`);

    return json({ deleted: true });
  } catch (err) {
    console.error('delete-account failed', uid, err instanceof Error ? err.message : err);
    return json({ error: "We couldn't delete your account. Try again, or contact support." }, 500);
  }
});
