/** List motion for the logger and the workout editor, so every insert and remove moves the same way. */

import { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { spring } from '@/theme';

/** Rows and panels slide into their new place instead of jumping. */
export const listLayout = LinearTransition.springify(spring.smooth.duration).dampingRatio(1);
export const listEnter = FadeIn.springify().duration(spring.smooth.duration).dampingRatio(1);
export const listExit = FadeOut.duration(160);
