/**
 * Shared sizes and list motion for the logger, so the stops on an exercise's
 * rail line up and every insert / remove moves the same way.
 */

import { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { minHit, space, spring } from '@/theme';

/** Set number / type button: a round stop on the rail. */
export const SET_W = Math.max(minHit, 48);
/** Weight and reps tiles: the number with its unit under it. */
export const FIELD_H = 56;
/** The round "done" check: the biggest control in the row. */
export const DONE_W = FIELD_H;
/** "L" / "R" tag in front of one-sided inputs. */
export const SIDE_W = 16;
export const COL_GAP = space.sm;

/** Rows and panels slide into their new place instead of jumping. */
export const listLayout = LinearTransition.springify(spring.smooth.duration).dampingRatio(1);
export const listEnter = FadeIn.springify().duration(spring.smooth.duration).dampingRatio(1);
export const listExit = FadeOut.duration(160);
