/**
 * Saves the onboarding profile in the background so launching never waits on
 * the network. The onboarding screen is gone by the time a slow request fails,
 * so a failure is reported with a native alert (it shows over any screen) that
 * offers to try again with the same answers.
 */

import { Alert } from 'react-native';

import { logWeight, upsertProfile, type Profile } from '@/lib/database';
import { haptic } from '@/theme';

export function saveProfileInBackground(
  profile: Partial<Profile> & { id: string },
  userId: string | null,
  weightLbs: number | undefined,
): void {
  const attempt = (isRetry: boolean) => {
    upsertProfile(profile)
      // First point on the weight chart
      .then(() => (userId && weightLbs ? logWeight(userId, weightLbs) : undefined))
      .then(() => { if (isRetry) haptic('success'); })
      .catch(() => {
        Alert.alert(
          "Your profile wasn't saved",
          "Redy couldn't reach the server, so your name, stats and goal aren't in your account yet. Until they are, your targets use the standard defaults.",
          [
            { text: 'Not now', style: 'cancel' },
            { text: 'Try again', onPress: () => attempt(true), isPreferred: true },
          ],
        );
      });
  };
  attempt(false);
}
