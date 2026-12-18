import { createClient } from '@supabase/supabase-js';

// Only the native storage/client setup is replaced. The app's query helpers
// and both users go through the local Auth and Data APIs with ordinary roles.
export function localClient() {
  return createClient('http://127.0.0.1:54321', Deno.env.get('LOCAL_ANON_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export const supabase = localClient();
