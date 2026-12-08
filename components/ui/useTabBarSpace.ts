import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout, space } from '@/theme';

/** Gap between the floating tab bar and the left and right screen edges. */
export const TAB_BAR_SIDE = space.lg;

/** How far the floating tab bar sits above the bottom edge: clear of the home indicator. */
export function useTabBarBottom(): number {
  return Math.max(useSafeAreaInsets().bottom, space.md);
}

/**
 * Height the floating tab bar covers at the bottom of a tab screen, with a
 * little air above it. Add it below the last item so that item can scroll
 * clear of the bar.
 */
export function useTabBarSpace(): number {
  return useTabBarBottom() + layout.tabRow + space.sm;
}
