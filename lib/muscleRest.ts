/**
 * How rested each muscle group is, from 0 (just trained hard) to 1. A hard session
 * wears off evenly over three days, and a short one leaves less to wear off.
 */

import type { LogExerciseDetail, WorkoutLog } from './database';
import type { BodyPart } from '@/constants/bodyPictures';
import type { Exercise } from '@/constants/exercises';
import { setsByPart } from './muscles';

export type Group = Exercise['muscle'];

const REST_HOURS = 72;
/** Working sets that tire a muscle group out completely. */
const FULL_SETS = 9;

const PARTS: Record<Group, readonly BodyPart[]> = {
  Legs: ['quads', 'hams', 'glutes', 'calves'],
  Core: ['abs', 'obliques'],
  Chest: ['chestUp', 'chestLow'],
  Back: ['lats', 'traps'],
  Shoulders: ['frontDelt', 'sideDelt', 'rearDelt'],
  Arms: ['biceps', 'triceps'],
};
export const GROUPS = Object.keys(PARTS) as Group[];

export function muscleRest(workouts: readonly WorkoutLog[], now: number): Record<Group, number> {
  const tired = Object.fromEntries(GROUPS.map(g => [g, 0])) as Record<Group, number>;
  for (const w of workouts) {
    const hours = (now - Date.parse(w.logged_at ?? '')) / 3_600_000;
    if (!(hours >= 0 && hours < REST_HOURS)) continue;
    const sets = setsByPart(((w.sets_detail ?? []) as LogExerciseDetail[]).map(ex => ({
      name: ex.name, muscle: ex.muscle, sets: ex.sets.filter(s => s.type !== 'W').length,
    })));
    for (const g of GROUPS) {
      const hardest = Math.max(...PARTS[g].map(p => sets[p] ?? 0));
      tired[g] += Math.min(1, hardest / FULL_SETS) * (1 - hours / REST_HOURS);
    }
  }
  return Object.fromEntries(GROUPS.map(g => [g, Math.max(0, 1 - tired[g])])) as Record<Group, number>;
}

export function restWord(share: number): string {
  if (share >= 0.95) return 'Rested';
  if (share >= 0.6) return 'Nearly there';
  if (share >= 0.4) return 'Half way';
  return 'Tired';
}
