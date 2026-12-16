// delete-account — Supabase Edge Function
//
// Permanently deletes the signed-in user's account and everything tied to it.
// Only the caller's own account can be deleted: the user id comes from their
// sign-in token, never from the request body.
//
// profiles.id is not a foreign key to auth.users, and some tables have no
// foreign key at all, so deleting the auth user alone would leave data behind.
// The data is removed first, in one transaction, by delete_user_data()
// (lib/migrations/004_reports_and_blocks.sql), then the auth user.
//
// Needs the SUPABASE_SERVICE_ROLE_KEY secret, which Supabase provides to Edge
// Functions automatically. It never leaves the server.

import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // ── Who is asking: only the signed-in user ──────────────────────────────
  const authHeader = req.headers.get('Authorization') ?? '';
  const asUser = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user }, error: userError } = await asUser.auth.getUser();
  // A retry after a dropped response: the earlier call already finished.
  if (userError?.code === 'user_not_found') return json({ deleted: true });
  if (userError && (userError.status ?? 0) >= 500) {
    return json({ error: 'The server is busy. Try again in a minute.' }, 503);
  }
  if (!user) return json({ error: 'Please sign in again to delete your account.' }, 401);

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const uid = user.id;

  try {
    const { error: dataError } = await admin.rpc('delete_user_data', { uid });
    if (dataError) throw new Error(`delete_user_data: ${dataError.message}`);

    const { error: authError } = await admin.auth.admin.deleteUser(uid);
    if (authError) throw new Error(`auth: ${authError.message}`);

    return json({ deleted: true });
  } catch (err) {
    console.error('delete-account failed', uid, err instanceof Error ? err.message : err);
    return json({ error: "We couldn't delete your account. Try again, or contact support." }, 500);
  }
});
