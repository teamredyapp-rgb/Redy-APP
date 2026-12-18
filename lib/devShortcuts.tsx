import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { supabase } from './supabase';
import { obKeyFor } from './onboardingStatus';

/** Dev only: signs in the .env.local test account and skips onboarding. Production builds drop the __DEV__ block. */
export async function devAutoSignIn(): Promise<void> {
  if (__DEV__) {
    const email    = process.env.EXPO_PUBLIC_DEV_EMAIL;
    const password = process.env.EXPO_PUBLIC_DEV_PASSWORD;
    if (!email || !password) {
      if (email || password) console.warn('Dev auto sign-in needs both EXPO_PUBLIC_DEV_EMAIL and EXPO_PUBLIC_DEV_PASSWORD.');
      return;
    }

    const { data: { session } } = await supabase.auth.getSession();
    let userId = session?.user.id;
    if (session?.user.email !== email) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        console.warn(`Dev auto sign-in failed: ${error.message}`);
        if (session) await supabase.auth.signOut({ scope: 'local' });
        return;
      }
      userId = data.user.id;
    }
    if (userId) await AsyncStorage.setItem(obKeyFor(userId), 'true');
  }
}

const PHONE_INSETS = { top: 59, right: 0, bottom: 34, left: 0 };

/** Dev only: iPhone 15 Pro safe areas inside public/phone.html (expo-router reports zero insets on web). */
export function withPhoneFrameInsets(children: ReactNode) {
  if (!__DEV__ || Platform.OS !== 'web' || !window.frameElement) return children;
  return <SafeAreaInsetsContext.Provider value={PHONE_INSETS}>{children}</SafeAreaInsetsContext.Provider>;
}
