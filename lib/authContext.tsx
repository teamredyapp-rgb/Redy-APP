import React, { createContext, useContext, useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { ensureProfile } from './database';
import { supabase } from './supabase';

interface AuthContextValue {
  session: Session | null;
  userId:  string | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  userId:  null,
  loading: true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id ?? null;
  // Saves need a profile row; this one is only missing if onboarding's save failed.
  useEffect(() => {
    if (userId) ensureProfile(userId).catch(() => {});
  }, [userId]);

  return (
    <AuthContext.Provider value={{ session, userId, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
