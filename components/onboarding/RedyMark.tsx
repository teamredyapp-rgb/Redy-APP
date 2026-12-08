/**
 * The Redy mark: a still, half-lit VoltOrb over the wordmark. Used by the
 * launch intro and the onboarding welcome so the two look the same.
 */

import { View } from 'react-native';

import { Txt } from '@/components/ui';
import { VoltOrb } from '@/components/VoltOrb';
import { space } from '@/theme';

/** Half lit: reads as the Volt gauge without claiming any progress. */
const MARK_PROGRESS = 0.5;

export function RedyMark({ size = 120 }: { size?: number }) {
  return (
    <View style={{ alignItems: 'center', gap: space.lg }}>
      <VoltOrb size={size} progress={MARK_PROGRESS} accessibilityLabel="Redy logo" />
      <Txt variant="display" accessibilityRole="header">Redy</Txt>
    </View>
  );
}
