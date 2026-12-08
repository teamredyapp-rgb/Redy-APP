/**
 * Shared column sizes and list motion for the logger, so the column headers
 * line up with the set rows and every insert / remove moves the same way.
 */

import { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { minHit, space, spring } from '@/theme';

/** Set number / type button. */
export const SET_W = Math.max(minHit, 48);
/** The "done" check: the biggest control in the row. */
export const DONE_W = 60;
/** Weight and reps inputs. */
export const FIELD_H = Math.max(minHit, 48);
/** "L" / "R" tag in front of one-sided inputs. */
export const SIDE_W = 16;
export const COL_GAP = space.sm;

/** Rows and panels slide into their new place instead of jumping. */
export const listLayout = LinearTransition.springify(spring.smooth.duration).dampingRatio(1);
export const listEnter = FadeIn.springify().duration(spring.smooth.duration).dampingRatio(1);
export const listExit = FadeOut.duration(160);
