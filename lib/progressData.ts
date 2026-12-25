/**
 * progressData.ts — the user's real history, turned into everything the Home and
 * Progress screens show: XP / level, weight chart, pillar averages, streaks,
 * badge stats (with the date each badge was earned) and today's totals.
 *
 * One shared store: any screen can call `refreshProgress(userId)` and every
 * screen using `useProgress()` updates. Calculations are pure functions so
 * they're easy to reason about and test.
 */

import { useSyncExternalStore } from 'react';
import { computeBadges, type UserStats } from './achievements';
import {
  fetchFoodLogsSince,
  fetchProfile,
  fetchRecoveryLogsSince,
  fetchWeightLogsSince,
  fetchWorkoutLogsSince,
  type FoodLog,
  type LogExerciseDetail,
  type Profile,
  type RecoveryLog,
  type WeightLog,
  type WorkoutLog,
} from './database';
import { weekBalance } from './muscles';
import { targetsFromProfile, type NutritionTargets } from './nutritionTargets';
import { supabase } from './supabase';
import { levelFromXP } from './xp';

export const HISTORY_DAYS = 366;

// ─── Dates ─────────────────────────────────────────────────────────────────────

/** Local calendar day, e.g. "2026-12-01". */
export function dayKey(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d;
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

function keyToDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon avoids DST edge cases
}

function addDays(key: string, n: number): string {
  const d = keyToDate(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Longest run of consecutive days in `days`. */
function longestStreak(days: Set<string>): number {
  let best = 0;
  for (const d of days) {
    if (days.has(addDays(d, -1))) continue; // not the start of a run
    let len = 1;
    while (days.has(addDays(d, len))) len++;
    best = Math.max(best, len);
  }
  return best;
}

/** Run of consecutive days ending today (or yesterday, if today isn't logged yet). */
function currentStreak(days: Set<string>): number {
  let cursor = dayKey(new Date());
  if (!days.has(cursor)) cursor = addDays(cursor, -1);
  let len = 0;
  while (days.has(cursor)) { len++; cursor = addDays(cursor, -1); }
  return len;
}

// ─── Raw data + derived results ────────────────────────────────────────────────

export interface XPEntry { amount: number; created_at: string }

interface RawData {
  profile:    Profile | null;
  weights:    WeightLog[];
  foods:      FoodLog[];
  workouts:   WorkoutLog[];
  recoveries: RecoveryLog[];
  xp:         XPEntry[];
}

export interface ProgressData extends RawData {
  targets:     NutritionTargets;
  totalXP:     number;
  stats:       UserStats;
  unlockDates: Record<string, string>;
  streaks:     { training: number; nutrition: number; recovery: number };
  today: {
    kcal: number; protein: number; carbs: number; fat: number;
    sets: number;
    latestRecovery: RecoveryLog | null;
  };
}

// ─── Strength lifts recognised for badges ──────────────────────────────────────

const LIFTS: { key: 'benchPressMax' | 'squatMax' | 'deadliftMax' | 'ohpMax'; match: RegExp; exclude?: RegExp }[] = [
  { key: 'benchPressMax', match: /bench press/i,                  exclude: /dumbbell|machine|incline|decline|close/i },
  { key: 'squatMax',      match: /squat/i,                        exclude: /split|goblet|jump|hack|bulgarian|smith/i },
  { key: 'deadliftMax',   match: /deadlift/i,                     exclude: /romanian|stiff|rdl|single/i },
  { key: 'ohpMax',        match: /overhead press|military press/i, exclude: /dumbbell|machine|seated/i },
];

// ─── Stats for badges ──────────────────────────────────────────────────────────

interface DayFood { kcal: number; protein: number; carbs: number; fat: number; meals: Set<string> }

function foodByDay(foods: FoodLog[]): Map<string, DayFood> {
  const map = new Map<string, DayFood>();
  for (const f of foods) {
    const k = dayKey(f.logged_at ?? '');
    const day = map.get(k) ?? { kcal: 0, protein: 0, carbs: 0, fat: 0, meals: new Set<string>() };
    day.kcal += f.calories; day.protein += f.protein; day.carbs += f.carbs; day.fat += f.fat;
    day.meals.add(f.meal_type);
    map.set(k, day);
  }
  return map;
}

const within = (value: number, target: number, pct: number) =>
  target > 0 && Math.abs(value - target) <= target * pct;

function computeStats(raw: RawData, targets: NutritionTargets, xpTotal: number): UserStats {
  // Strength PRs from logged sets
  const lifts = { benchPressMax: 0, squatMax: 0, deadliftMax: 0, ohpMax: 0 };
  for (const w of raw.workouts) {
    for (const ex of (w.sets_detail ?? []) as LogExerciseDetail[]) {
      const lift = LIFTS.find(l => l.match.test(ex.name) && !l.exclude?.test(ex.name));
      if (!lift) continue;
      for (const set of ex.sets) {
        const weight = parseFloat(set.weight) || 0;
        if ((parseInt(set.reps) || 0) > 0) lifts[lift.key] = Math.max(lifts[lift.key], weight);
      }
    }
  }

  const foodDays     = foodByDay(raw.foods);
  const workoutDays  = new Set(raw.workouts.map(w => dayKey(w.logged_at ?? '')));
  const recoveryDays = new Set(raw.recoveries.map(r => dayKey(r.logged_at ?? '')));
  const anyDays      = new Set([...foodDays.keys(), ...workoutDays, ...recoveryDays]);

  const daysWhere = (pred: (d: DayFood) => boolean) =>
    new Set([...foodDays].filter(([, d]) => pred(d)).map(([k]) => k));

  const sleepGoalDays = new Set(raw.recoveries.filter(r => r.sleep_hours >= 8).map(r => dayKey(r.logged_at ?? '')));

  return {
    ...lifts,
    // No run tracking yet — cardio badges stay locked
    mileBestMin: 0, fiveKBestMin: 0, tenKBestMin: 0,
    maxLogStreak:      longestStreak(anyDays),
    proteinGoalStreak: longestStreak(daysWhere(d => d.protein >= targets.protein)),
    calorieGoalStreak: longestStreak(daysWhere(d => Math.abs(d.kcal - targets.kcal) <= 100)),
    macroPerfectDays:  daysWhere(d =>
      within(d.protein, targets.protein, 0.1) && within(d.carbs, targets.carbs, 0.1) && within(d.fat, targets.fat, 0.1),
    ).size,
    mealLogStreak:     longestStreak(daysWhere(d => d.meals.has('Breakfast') && d.meals.has('Lunch') && d.meals.has('Dinner'))),
    sleepGoalStreak:   longestStreak(sleepGoalDays),
    everPerfectScore:  raw.recoveries.some(r => r.score >= 10),
    recoveryCheckInStreak: longestStreak(recoveryDays),
    mindBodyStreak:    longestStreak(recoveryDays), // each check-in records mood + sleep
    level:             levelFromXP(xpTotal).level,
  };
}

/** Replays history day by day to find the date each badge was first earned. */
function computeUnlockDates(raw: RawData, targets: NutritionTargets): Record<string, string> {
  const dates: Record<string, string> = {};
  const allDays = [...new Set([
    ...raw.foods.map(f => dayKey(f.logged_at ?? '')),
    ...raw.workouts.map(w => dayKey(w.logged_at ?? '')),
    ...raw.recoveries.map(r => dayKey(r.logged_at ?? '')),
    ...raw.xp.map(x => dayKey(x.created_at)),
  ])].sort();

  for (const day of allDays) {
    const upTo = (iso?: string) => !!iso && dayKey(iso) <= day;
    const slice: RawData = {
      ...raw,
      foods:      raw.foods.filter(f => upTo(f.logged_at)),
      workouts:   raw.workouts.filter(w => upTo(w.logged_at)),
      recoveries: raw.recoveries.filter(r => upTo(r.logged_at)),
    };
    const xpSoFar = raw.xp.filter(x => upTo(x.created_at)).reduce((s, x) => s + x.amount, 0);
    for (const badge of computeBadges(computeStats(slice, targets, xpSoFar))) {
      if (badge.unlocked && !dates[badge.id]) dates[badge.id] = day;
    }
  }
  return dates;
}

function derive(raw: RawData): ProgressData {
  const targets = targetsFromProfile(raw.profile);
  const totalXP = raw.xp.reduce((s, x) => s + x.amount, 0);
  const todayKey = dayKey(new Date());
  const todayFood = foodByDay(raw.foods).get(todayKey);

  const todaySets = raw.workouts
    .filter(w => dayKey(w.logged_at ?? '') === todayKey)
    .reduce((n, w) => n + ((w.sets_detail ?? []) as LogExerciseDetail[]).reduce((m, ex) => m + ex.sets.length, 0), 0);

  return {
    ...raw,
    targets,
    totalXP,
    stats:       computeStats(raw, targets, totalXP),
    unlockDates: computeUnlockDates(raw, targets),
    streaks: {
      training:  currentStreak(new Set(raw.workouts.map(w => dayKey(w.logged_at ?? '')))),
      nutrition: currentStreak(new Set(raw.foods.map(f => dayKey(f.logged_at ?? '')))),
      recovery:  currentStreak(new Set(raw.recoveries.map(r => dayKey(r.logged_at ?? '')))),
    },
    today: {
      kcal:    Math.round(todayFood?.kcal ?? 0),
      protein: Math.round(todayFood?.protein ?? 0),
      carbs:   Math.round(todayFood?.carbs ?? 0),
      fat:     Math.round(todayFood?.fat ?? 0),
      sets:    todaySets,
      latestRecovery: raw.recoveries[raw.recoveries.length - 1] ?? null,
    },
  };
}

// ─── Chart + average helpers (by range) ────────────────────────────────────────

/** Four weeks, or less for someone who started later. */
const BALANCE_DAYS = 28;

/** Sets a week for every muscle, over the last four weeks. */
export function muscleBalance(data: ProgressData) {
  const age = (w: WorkoutLog) => (Date.now() - new Date(w.logged_at ?? 0).getTime()) / 86_400_000;
  const days = Math.min(Math.max(...data.workouts.map(age), 0), BALANCE_DAYS);
  const lifts = data.workouts
    .filter(w => age(w) <= BALANCE_DAYS)
    .flatMap(w => ((w.sets_detail ?? []) as LogExerciseDetail[]).map(ex => ({ name: ex.name, muscle: ex.muscle, sets: ex.sets.length })));
  return weekBalance(lifts, Math.max(days / 7, 1));
}

export type Range = 'Week' | 'Month' | '3M' | 'Year';
const RANGE_DAYS: Record<Range, number> = { Week: 7, Month: 28, '3M': 91, Year: 365 };
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const inRange = (iso: string | undefined, range: Range) =>
  !!iso && Date.now() - new Date(iso).getTime() <= RANGE_DAYS[range] * 86_400_000;

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Points for the weight chart. Empty when there are no weigh-ins in the range. */
export function weightSeries(data: ProgressData, range: Range): { label: string; value: number }[] {
  const logs = data.weights.filter(w => inRange(w.logged_at, range));
  const buckets = new Map<string, { label: string; values: number[] }>();
  const place = (d: Date): [key: string, label: string] => {
    if (range === 'Week') return [dayKey(d), WEEKDAY[d.getDay()]];
    if (range === 'Month') {
      const week = 3 - Math.min(Math.floor((Date.now() - d.getTime()) / (7 * 86_400_000)), 3);
      return [`w${week}`, `Week ${week + 1}`];
    }
    return [`${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}`, MONTH[d.getMonth()]];
  };

  for (const w of logs) {
    const [key, label] = place(new Date(w.logged_at!));
    const b = buckets.get(key) ?? { label, values: [] };
    b.values.push(w.weight_lbs);
    buckets.set(key, b);
  }

  const [now] = place(new Date());
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, b]) => (key === now
      ? { label: 'Now', value: b.values[b.values.length - 1] } // the newest weigh-in, whatever the range
      : { label: b.label, value: Math.round(avg(b.values) * 10) / 10 }));
}

/** Averages for the three pillar cards. `null` means nothing logged in the range. */
export function pillarAverages(data: ProgressData, range: Range) {
  const recov = data.recoveries.filter(r => inRange(r.logged_at, range)).map(r => r.score);
  const foodDays = [...foodByDay(data.foods.filter(f => inRange(f.logged_at, range))).values()];
  const workouts = data.workouts.filter(w => inRange(w.logged_at, range)).length;
  return {
    recovery: recov.length ? Math.round(avg(recov) * 10) / 10 : null,
    calories: foodDays.length ? Math.round(avg(foodDays.map(d => d.kcal))) : null,
    workouts: Math.round((workouts / (RANGE_DAYS[range] / 7)) * 10) / 10,
  };
}

// ─── Shared store ──────────────────────────────────────────────────────────────

export interface ProgressState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  data:   ProgressData | null;
}

let state: ProgressState = { status: 'idle', data: null };
const listeners = new Set<() => void>();
const setState = (next: ProgressState) => { state = next; listeners.forEach(l => l()); };

let inFlight: Promise<void> | null = null;
/** Whose history this is. */
let owner: string | null = null;
/** Goes up at every reset: a load that started before it belongs to another account. */
let turn = 0;

/** Reloads the user's history. Safe to call often — concurrent calls share one request. */
export function refreshProgress(userId: string | null | undefined): Promise<void> {
  if (!userId) return Promise.resolve();
  if (owner !== userId) { resetProgress(); owner = userId; }
  if (inFlight) return inFlight;
  if (!state.data) setState({ ...state, status: 'loading' });

  const mine = turn;
  inFlight = (async () => {
    try {
      const [profile, weights, foods, workouts, recoveries, xpRes] = await Promise.all([
        fetchProfile(userId),
        // weight_logs may not exist until migration 002 is run — treat as empty
        fetchWeightLogsSince(userId, HISTORY_DAYS).catch(() => [] as WeightLog[]),
        fetchFoodLogsSince(userId, HISTORY_DAYS),
        fetchWorkoutLogsSince(userId, HISTORY_DAYS),
        fetchRecoveryLogsSince(userId, HISTORY_DAYS),
        supabase.from('xp_logs').select('amount, created_at').eq('user_id', userId),
      ]);
      if (xpRes.error) throw xpRes.error;
      if (mine !== turn) return;
      setState({
        status: 'ready',
        data: derive({ profile, weights, foods, workouts, recoveries, xp: (xpRes.data ?? []) as XPEntry[] }),
      });
    } catch {
      if (mine === turn) setState({ ...state, status: state.data ? 'ready' : 'error' });
    } finally {
      if (mine === turn) inFlight = null;
    }
  })();
  return inFlight;
}

/** Clears cached data (call on sign-out so the next account starts clean). */
export function resetProgress() {
  turn += 1;
  owner = null;
  inFlight = null;
  setState({ status: 'idle', data: null });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const getSnapshot = () => state;

/** Current progress data; re-renders when any screen refreshes it. */
export function useProgress(): ProgressState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
