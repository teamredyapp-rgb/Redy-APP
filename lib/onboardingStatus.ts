import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchProfile } from './database';

export const OB_KEY = 'onboardingComplete';

/** Per-account flag, so two people on one phone each get their own onboarding. */
export const obKeyFor = (userId: string) => `${OB_KEY}_${userId}`;

/**
 * True when this user has already finished onboarding — either on this device,
 * or on any device (their saved profile already has a goal + activity level).
 * The second check stops returning users from being sent through onboarding
 * again after signing out or reinstalling.
 */
export async function hasCompletedOnboarding(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  try {
    if ((await AsyncStorage.getItem(obKeyFor(userId))) === 'true') return true;
  } catch { /* fall through to profile check */ }

  try {
    const profile = await fetchProfile(userId);
    if (profile?.goal && profile?.activity_level) {
      AsyncStorage.setItem(obKeyFor(userId), 'true').catch(() => {});
      return true;
    }
  } catch { /* offline — treat as not completed */ }
  return false;
}

/** Route to send a signed-in user to. */
export async function homeRouteFor(userId: string | null | undefined): Promise<'/(tabs)' | '/onboarding'> {
  return (await hasCompletedOnboarding(userId)) ? '/(tabs)' : '/onboarding';
}
