/**
 * Onboarding answers and the rules around them: unit conversion, validation,
 * the daily targets shown at the end and the profile that gets saved.
 * Values are kept exactly as typed (strings) until they are saved.
 */

import { LEGAL } from '@/constants/legal';
import { calcMacros, type Gender } from '@/lib/nutritionTargets';
import { cmToFtIn, ftInToCm, kgToLbs, lbsToKg, type UnitSystem } from '@/lib/unitSystem';
import type { Profile } from '@/lib/database';

export interface OnboardingForm {
  name: string;
  unitSystem: UnitSystem;
  currentWeight: string;
  goalWeight: string;
  heightFt: string;
  heightIn: string;
  heightCm: string;
  age: string;
  gender: Gender;
  bodyFat: string;
  goal: string | null;
  activityLevel: string | null;
}

export const EMPTY_FORM: OnboardingForm = {
  name: '',
  unitSystem: 'imperial',
  currentWeight: '',
  goalWeight: '',
  heightFt: '',
  heightIn: '',
  heightCm: '',
  age: '',
  gender: 'other',
  bodyFat: '',
  goal: null,
  activityLevel: null,
};

/** What a number shows in grey until it is answered, and where its buttons start from. */
export const SUGGESTED = {
  age: '25',
  weight: { imperial: '170', metric: '77' },
  heightFt: '5',
  heightIn: '8',
  heightCm: '173',
  bodyFat: '18',
} as const;

/** The youngest age Redy allows. Comes from the Terms and Privacy Policy so they always match. */
export const AGE_MIN = LEGAL.minAge;
export const AGE_MAX = 120;

/** Switch units, converting any weights and height already typed. */
export function withUnits(form: OnboardingForm, next: UnitSystem): OnboardingForm {
  if (next === form.unitSystem) return form;
  const out: OnboardingForm = { ...form, unitSystem: next };

  const cw = parseFloat(form.currentWeight);
  if (!isNaN(cw) && cw > 0) out.currentWeight = String(next === 'metric' ? lbsToKg(cw) : kgToLbs(cw));
  const gw = parseFloat(form.goalWeight);
  if (!isNaN(gw) && gw > 0) out.goalWeight = String(next === 'metric' ? lbsToKg(gw) : kgToLbs(gw));

  if (next === 'metric') {
    const ft = parseInt(form.heightFt, 10) || 0;
    const ins = parseInt(form.heightIn, 10) || 0;
    if (ft || ins) out.heightCm = String(ftInToCm(ft, ins));
  } else {
    const cm = parseFloat(form.heightCm);
    if (!isNaN(cm) && cm > 0) {
      const { ft, inches } = cmToFtIn(cm);
      out.heightFt = String(ft);
      out.heightIn = String(inches);
    }
  }
  return out;
}

// ─── Minus and plus ────────────────────────────────────────────────────────────

/** One up or down. An empty answer first takes the number it suggests. */
export function stepNumber(value: string, suggested: string, by: -1 | 1, min: number, max: number): string {
  const n = parseFloat(value);
  if (isNaN(n)) return suggested;
  return String(Math.min(max, Math.max(min, Math.round((n + by) * 10) / 10)));
}

const INCHES: [number, number] = [36, 95];
const CENTIMETRES: [number, number] = [90, 240];

/** Height goes up an inch, or a centimetre, at a time. */
export function stepHeight(form: OnboardingForm, by: -1 | 1): Partial<OnboardingForm> {
  if (form.unitSystem === 'metric') return { heightCm: stepNumber(form.heightCm, SUGGESTED.heightCm, by, ...CENTIMETRES) };
  if (!form.heightFt && !form.heightIn) return { heightFt: SUGGESTED.heightFt, heightIn: SUGGESTED.heightIn };
  const inches = (parseInt(form.heightFt, 10) || 0) * 12 + (parseInt(form.heightIn, 10) || 0) + by;
  const total = Math.min(INCHES[1], Math.max(INCHES[0], inches));
  return { heightFt: String(Math.floor(total / 12)), heightIn: String(total % 12) };
}

// ─── Validation ────────────────────────────────────────────────────────────────

export function ageIsValid(age: string): boolean {
  const t = age.trim();
  if (!/^\d{1,3}$/.test(t)) return false;
  const n = parseInt(t, 10);
  return n >= AGE_MIN && n <= AGE_MAX;
}

/** Message shown at the age field, or null while it is empty or fine. */
export function ageError(age: string): string | null {
  if (!age.trim() || ageIsValid(age)) return null;
  const n = parseInt(age.trim(), 10);
  if (/^\d{1,3}$/.test(age.trim()) && n < AGE_MIN) return `Redy is for people ${AGE_MIN} and older`;
  return `Enter an age between ${AGE_MIN} and ${AGE_MAX}`;
}

export function weightIsValid(weight: string): boolean {
  const n = parseFloat(weight);
  return !isNaN(n) && n > 0;
}

/** Height in cm from whichever fields the current units use; 0 when not given. */
function heightCmOf(form: OnboardingForm): number {
  if (form.unitSystem === 'metric') return parseFloat(form.heightCm) || 0;
  return ftInToCm(parseInt(form.heightFt, 10) || 0, parseInt(form.heightIn, 10) || 0);
}

// ─── Daily targets ─────────────────────────────────────────────────────────────

export type Macros = ReturnType<typeof calcMacros>;
/** Why targets can't be worked out yet; the summary says this, not a guess. */
export type MissingForTargets = 'weight' | 'age' | 'height' | 'goal' | 'activity';

/** Same inputs and the same calculation the app has always used (kg / cm). */
export function targetsFor(form: OnboardingForm): { macros: Macros } | { missing: MissingForTargets } {
  const wt = parseFloat(form.currentWeight);
  if (!wt || wt <= 0) return { missing: 'weight' };
  if (!ageIsValid(form.age)) return { missing: 'age' };
  if (!form.goal) return { missing: 'goal' };
  if (!form.activityLevel) return { missing: 'activity' };
  const htCm = heightCmOf(form);
  if (htCm <= 0) return { missing: 'height' };

  const wtKg = form.unitSystem === 'metric' ? wt : lbsToKg(wt);
  return { macros: calcMacros(wtKg, htCm, parseInt(form.age, 10), form.gender, form.activityLevel, form.goal) };
}

// ─── What gets saved ───────────────────────────────────────────────────────────

/**
 * The profile row and the first weight-log entry. Weight is always stored in
 * lbs and height in cm, whatever units were shown.
 */
export function profileFrom(form: OnboardingForm, userId: string | null): {
  profile: Partial<Profile> & { id: string };
  weightLbs: number | undefined;
} {
  const rawCW = parseFloat(form.currentWeight) || 0;
  const rawGW = parseFloat(form.goalWeight) || 0;
  const wt = rawCW > 0 ? (form.unitSystem === 'metric' ? kgToLbs(rawCW) : rawCW) : undefined;
  const gwt = rawGW > 0 ? (form.unitSystem === 'metric' ? kgToLbs(rawGW) : rawGW) : undefined;

  let heightCm: number | undefined;
  if (form.unitSystem === 'metric') {
    const cm = parseFloat(form.heightCm);
    heightCm = cm > 0 ? cm : undefined;
  } else {
    const ft = parseInt(form.heightFt, 10) || 0;
    const ins = parseInt(form.heightIn, 10) || 0;
    heightCm = ft || ins ? ftInToCm(ft, ins) : undefined;
  }

  const ageNum = parseInt(form.age, 10);
  const bfNum = parseFloat(form.bodyFat);

  return {
    profile: {
      id: userId ?? '',
      username: form.name.trim() || undefined,
      current_weight: wt,
      goal_weight: gwt,
      height_cm: heightCm,
      goal: form.goal ?? undefined,
      activity_level: form.activityLevel ?? undefined,
      unit_system: form.unitSystem,
      age: !isNaN(ageNum) && ageNum > 0 ? ageNum : undefined,
      gender: form.gender,
      body_fat: !isNaN(bfNum) && bfNum > 0 ? bfNum : undefined,
    },
    weightLbs: wt,
  };
}
