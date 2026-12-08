/**
 * Shared springs for the sign-in screens: content that appears, leaves, or is
 * pushed by something above it moves on the calm `smooth` spring (no bounce).
 */

import { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { spring } from '@/theme';

export const fadeIn = FadeIn.springify().duration(spring.smooth.duration).dampingRatio(1);
export const fadeOut = FadeOut.springify().duration(spring.snappy.duration).dampingRatio(1);
/** For blocks that shift when something above them appears or goes away. */
export const settle = LinearTransition.springify().duration(spring.smooth.duration).dampingRatio(1);
