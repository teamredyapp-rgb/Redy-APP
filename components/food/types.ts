/**
 * Food tab: shared types, portion maths and date helpers.
 */

import type { FoodLog } from '@/lib/database';

// ─── Foods and portions ────────────────────────────────────────────────────────

export type FoodUnit = 'serving' | 'g' | 'oz' | 'cup' | 'tbsp' | 'tsp' | 'ml';

export interface Portion {
  amount: number;
  unit: FoodUnit;
}

export interface FoodResult {
  id: string;
  name: string;
  brand: string;
  kcalPerServing: number;
  proteinPerServing: number;
  carbsPerServing: number;
  fatPerServing: number;
  serving: string;
  servingGrams: number;
  imageUrl: string;
  /** Set for photo results: an AI estimate the person should check before adding. */
  ai?: { confidence: 'high' | 'medium' | 'low' };
  /** The portion logged last time, so "Add again" repeats it. */
  last?: Portion;
}

const UNIT_TO_GRAMS: Record<FoodUnit, number> = {
  serving: 0, g: 1, oz: 28.35, cup: 240, tbsp: 15, tsp: 5, ml: 1,
};

/** How far one tap of the minus / plus buttons moves the amount. */
export const UNIT_STEP: Record<FoodUnit, number> = {
  serving: 0.25, g: 25, oz: 0.5, cup: 0.25, tbsp: 1, tsp: 1, ml: 25,
};

/** The amount a unit starts at when it is picked. */
export const UNIT_DEFAULT: Record<FoodUnit, number> = {
  serving: 1, g: 100, oz: 2, cup: 1, tbsp: 2, tsp: 3, ml: 100,
};

export const ONE_SERVING: Portion = { amount: 1, unit: 'serving' };

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

export function portionGrams(food: FoodResult, p: Portion): number {
  const unitGrams = p.unit === 'serving' ? food.servingGrams : UNIT_TO_GRAMS[p.unit];
  return p.amount * unitGrams;
}

/** How many of the food's servings a portion is. */
export function portionScale(food: FoodResult, p: Portion): number {
  return food.servingGrams > 0 ? portionGrams(food, p) / food.servingGrams : p.amount;
}

export function macrosFor(food: FoodResult, p: Portion): Macros {
  const k = portionScale(food, p);
  return {
    kcal: Math.round(food.kcalPerServing * k),
    protein: round1(food.proteinPerServing * k),
    carbs: round1(food.carbsPerServing * k),
    fat: round1(food.fatPerServing * k),
  };
}

/** The unit after an amount: "serving", "servings", "g". */
export const unitWord = (p: Portion) =>
  (p.unit === 'serving' || p.unit === 'cup') && p.amount !== 1 ? `${p.unit}s` : p.unit;

/** "1 serving", "1.5 servings", "150 g", "2 tbsp". */
export const portionText = (p: Portion) => `${p.amount} ${unitWord(p)}`;

// ─── Meals ─────────────────────────────────────────────────────────────────────

export type MealType = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';

export const MEAL_ORDER: readonly MealType[] = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];

/** The meal people are most likely logging at this hour. */
export function mealForHour(hour: number): MealType {
  if (hour >= 4 && hour < 11) return 'Breakfast';
  if (hour >= 11 && hour < 15) return 'Lunch';
  if (hour >= 17 && hour < 22) return 'Dinner';
  return 'Snack';
}

export function mealNow(): MealType {
  return mealForHour(new Date().getHours());
}

/** One entry in the day's log. `key` is local; `dbId` is set once the row is saved. */
export interface LoggedFood extends Macros {
  key: string;
  dbId?: string;
  name: string;
  time: string;
  meal: MealType;
}

export function timeText(d: Date): string {
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function toLogged(log: FoodLog): LoggedFood {
  const meal = (MEAL_ORDER as readonly string[]).includes(log.meal_type) ? (log.meal_type as MealType) : 'Snack';
  return {
    key: log.id ?? `db-${log.food_name}-${log.logged_at}`,
    dbId: log.id,
    name: log.food_name,
    kcal: log.calories,
    protein: log.protein,
    carbs: log.carbs,
    fat: log.fat,
    time: log.logged_at ? timeText(new Date(log.logged_at)) : '',
    meal,
  };
}

export function totalsOf(list: readonly Macros[]): Macros {
  return {
    kcal: list.reduce((a, m) => a + m.kcal, 0),
    protein: round1(list.reduce((a, m) => a + m.protein, 0)),
    carbs: round1(list.reduce((a, m) => a + m.carbs, 0)),
    fat: round1(list.reduce((a, m) => a + m.fat, 0)),
  };
}

// ─── Dates ─────────────────────────────────────────────────────────────────────

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** "Today", "Yesterday" or "Sat, Dec 5". */
export function dayLabel(d: Date, today: Date): string {
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, addDays(today, -1))) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** "Saturday, December 5". */
export function longDate(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

/** When you last had a food, as part of a sentence: "you had it Friday". */
export function eatenText(at: Date, today: Date): string {
  const days = Math.round((startOfDay(today).getTime() - startOfDay(at).getTime()) / 86_400_000);
  const when = days <= 0 ? 'today'
    : days === 1 ? 'yesterday'
    : at.toLocaleDateString('en-US', days < 7 ? { weekday: 'long' } : { month: 'short', day: 'numeric' });
  return `you had it ${when}`;
}

/** When a food logged now for `day` should be stamped: now for today, noon for other days. */
export function loggedAtFor(day: Date, today: Date): Date {
  if (sameDay(day, today)) return new Date();
  const d = new Date(day);
  d.setHours(12, 0, 0, 0);
  return d;
}
