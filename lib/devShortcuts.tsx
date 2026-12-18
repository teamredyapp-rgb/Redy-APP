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

/** How the workout deck on the Train tab moves between workouts. */
export type MotionMode = 'system' | 'forceSpring' | 'reduce';

/**
 * Dev only: the deck's motion in the preview.
 *   system       follow the phone's or browser's Reduce Motion setting
 *   forceSpring  always play the spring, even when Reduce Motion is on
 *   reduce       always show the stationary fade
 * Change it here, or set EXPO_PUBLIC_DEV_MOTION in .env.local, or on web add
 * ?motion=reduce to the address. Release builds always use 'system'.
 */
const PREVIEW_MOTION: MotionMode = 'forceSpring';

const isMotionMode = (v: unknown): v is MotionMode => v === 'system' || v === 'forceSpring' || v === 'reduce';

/** What the page's address asked for when the app loaded (web only). Read once: moving between tabs drops it from the address. */
const fromAddress = (name: string): string | null =>
  __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get(name)
    : null;
const ADDRESS_MOTION = fromAddress('motion');
const ADDRESS_DECK = fromAddress('deck');

export function previewMotionMode(): MotionMode {
  if (!__DEV__) return 'system';
  if (isMotionMode(ADDRESS_MOTION)) return ADDRESS_MOTION;
  const fromEnv = process.env.EXPO_PUBLIC_DEV_MOTION;
  return isMotionMode(fromEnv) ? fromEnv : PREVIEW_MOTION;
}

/**
 * Dev only, web: ?deck=7 makes the workout deck show that many workouts, by
 * repeating or trimming the real list, so a deck of 0, 1, 2 or 7 can be checked
 * without that many saved workouts. Every other case returns the list untouched.
 */
export function previewDeck<T extends { id: string; title: string }>(list: T[]): T[] {
  const size = ADDRESS_DECK === null ? NaN : Number(ADDRESS_DECK);
  if (!Number.isInteger(size) || size < 0 || list.length === 0) return list;
  return Array.from({ length: size }, (_, i) => {
    const item = list[i % list.length];
    const copy = Math.floor(i / list.length);
    return copy === 0 ? item : { ...item, id: `${item.id}-copy${copy}`, title: `${item.title} ${copy + 1}` };
  });
}

const PHONE_INSETS = { top: 59, right: 0, bottom: 34, left: 0 };

/** Dev only: iPhone 15 Pro safe areas inside public/phone.html (expo-router reports zero insets on web). */
export function withPhoneFrameInsets(children: ReactNode) {
  if (!__DEV__ || Platform.OS !== 'web' || !window.frameElement) return children;
  return <SafeAreaInsetsContext.Provider value={PHONE_INSETS}>{children}</SafeAreaInsetsContext.Provider>;
}
