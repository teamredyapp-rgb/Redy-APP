import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout } from '@/theme';

/**
 * Height the floating tab bar covers at the bottom of a tab screen. Add it
 * below the last item so that item can scroll clear of the bar.
 */
export function useTabBarSpace(): number {
  return layout.tabRow + useSafeAreaInsets().bottom;
}
