/**
 * Motion tokens. Everything moves on a spring (duration first, then bounce):
 *   smooth  no bounce, the default for sheets, bars and layout
 *   snappy  brisk, for presses and small state changes
 *   hero    visibly bouncy (about 0.3), only for level-up and other earned moments
 *
 * Reanimated honours the system Reduce Motion setting for these by default
 * (animations jump to their end value). Loops and decorative movement must also
 * check `useReducedMotion()` and not start at all.
 */

import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export const spring = {
  smooth: { duration: 380, dampingRatio: 1 },
  snappy: { duration: 240, dampingRatio: 0.9 },
  hero: { duration: 520, dampingRatio: 0.7 },
} as const;

export type Haptic = 'select' | 'light' | 'medium' | 'success' | 'warning';

/** Haptic feedback matched to the action. Does nothing on web. */
export function haptic(kind: Haptic): void {
  if (Platform.OS === 'web') return;
  const run =
    kind === 'select' ? Haptics.selectionAsync()
    : kind === 'light' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    : kind === 'medium' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    : kind === 'success' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  run.catch(() => {});
}
