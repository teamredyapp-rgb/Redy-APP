/**
 * sets.ts — helpers for single-side (unilateral) exercises.
 *
 * A unilateral set stores the LEFT side in `weight` / `reps` and the RIGHT side
 * in `rWeight` / `rReps` (live workout) or `r_weight` / `r_reps` (saved logs).
 * Keeping both sides in one set means set counts, streaks and templates stay
 * correct without double counting.
 */

/** One-arm / one-leg movements, recognised by name. Users can still toggle L/R on any exercise. */
const UNILATERAL_PATTERN =
  /single[- ]?(arm|leg)|one[- ]?(arm|leg)|unilateral|concentration curl|kickback|bulgarian|split squat|lunge|step[- ]?ups?|suitcase|pistol/i;

export function isUnilateralName(name: string): boolean {
  return UNILATERAL_PATTERN.test(name);
}

const num = (v: string | undefined) => parseFloat(v ?? '') || 0;
const int = (v: string | undefined) => parseInt(v ?? '', 10) || 0;

/** The heaviest weight, and the most reps done with it. */
export interface Best { weight: number; reps: number }

/** More weight wins, then more reps with the same weight. */
export const beats = (a: Best, b: Best) => a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps);

/**
 * The better side of a set, with the reps of that side: 25 lb × 12 and 30 lb × 6 is
 * never 30 lb × 12. Leave the right side out when both sides lift together.
 */
export function bestSide(weight: string, reps: string, rWeight?: string, rReps?: string): Best {
  const left = { weight: num(weight), reps: int(reps) };
  const right = { weight: num(rWeight), reps: int(rReps) };
  return right.reps > 0 && (left.reps === 0 || beats(right, left)) ? right : left;
}

/** weight × reps, summing both sides when there is a right side. */
export function setVolume(weight: string, reps: string, rWeight?: string, rReps?: string): number {
  const left = num(weight) * int(reps);
  const hasRight = (rWeight ?? '') !== '' || (rReps ?? '') !== '';
  return hasRight ? left + num(rWeight) * int(rReps) : left;
}

/** "135 lbs × 8 reps", or for one-sided sets "L 30 × 10 · R 30 × 9 lbs". */
export function formatSet(weight: string, reps: string, rWeight?: string, rReps?: string): string {
  const hasRight = (rWeight ?? '') !== '' || (rReps ?? '') !== '';
  if (!hasRight) return `${weight || '0'} lbs × ${reps || '0'} reps`;
  return `L ${weight || '0'} × ${reps || '0'}  ·  R ${rWeight || '0'} × ${rReps || '0'}  lbs`;
}
