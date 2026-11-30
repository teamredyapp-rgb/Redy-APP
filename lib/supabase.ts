import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL  = 'https://tssnbwbwjqivkdmhbcbz.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRzc25id2J3anFpdmtkbWhiY2J6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxOTQzMjAsImV4cCI6MjA5MTc3MDMyMH0.ueGrWuhR89b1gDa7-atTYJ6MJlSy_DASM634KukWG7I';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: {
    storage:            AsyncStorage,
    autoRefreshToken:   true,
    persistSession:     true,
    detectSessionInUrl: false,
  },
  global: {
    // Explicitly bind the React Native global fetch so supabase-js doesn't
    // capture a stale reference through its module-scope closure (common
    // failure mode with Metro's CJS bundling + New Architecture).
    fetch: fetch.bind(globalThis),
  },
});
