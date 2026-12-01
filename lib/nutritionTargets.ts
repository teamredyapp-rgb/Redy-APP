/**
 * nutritionTargets.ts — daily calorie and macro targets.
 *
 * Shared by onboarding (which shows the numbers) and the Home / Food /
 * Progress screens (which measure the user against them), so everyone sees
 * the same targets.
 */

import type { Profile } from './database';
import { lbsToKg } from './unitSystem';

export type Gender = 'male' | 'female' | 'other';

export const ACTIVITY_MULT: Record<string, number> = {
  sedentary: 1.2, lightly_active: 1.375, moderately_active: 1.55, very_active: 1.725,
};

export const GOAL_KCAL_DELTA: Record<string, number> = {
  lose_weight: -400, build_muscle: 250, improve_performance: 0, stay_healthy: 0,
};

export interface NutritionTargets {
  kcal:    number;
  protein: number; // g
  carbs:   number; // g
  fat:     number; // g
}

/** Used until the user's profile has enough information to calculate real targets. */
export const DEFAULT_TARGETS: NutritionTargets = { kcal: 2500, protein: 180, carbs: 250, fat: 70 };

/** Mifflin-St Jeor BMR × activity, adjusted for goal; 30/40/30 protein/carb/fat split. */
export function calcMacros(
  weightKg: number,
  heightCm: number,
  age: number,
  gender: Gender,
  actId: string,
  goalId: string,
) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  const bmr  = gender === 'male' ? base + 5 : gender === 'female' ? base - 161 : base - 78;
  const tdee = Math.round(bmr * (ACTIVITY_MULT[actId] ?? 1.375));
  const cals = Math.max(1200, tdee + (GOAL_KCAL_DELTA[goalId] ?? 0));

  const protein = Math.round((cals * 0.30) / 4);
  const fat     = Math.round((cals * 0.30) / 9);
  const carbs   = Math.round((cals * 0.40) / 4);

  return { cals, prot: protein, fat, carbs, tdee };
}

/** Targets for a saved profile (weight stored in lbs, height in cm). */
export function targetsFromProfile(profile: Profile | null | undefined): NutritionTargets {
  const lbs = Number(profile?.current_weight);
  const cm  = Number(profile?.height_cm);
  const age = Number(profile?.age);
  if (!lbs || !cm || !age || !profile?.activity_level || !profile?.goal) return DEFAULT_TARGETS;

  const gender = (['male', 'female'].includes(profile.gender ?? '') ? profile.gender : 'other') as Gender;
  const m = calcMacros(lbsToKg(lbs), cm, age, gender, profile.activity_level, profile.goal);
  return { kcal: m.cals, protein: m.prot, carbs: m.carbs, fat: m.fat };
}
