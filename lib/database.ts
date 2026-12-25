/**
 * database.ts — Table types and query helpers.
 *
 * The database schema lives in lib/schema.sql, and security policies in
 * lib/migrations/. Run those in the Supabase SQL editor when setting up.
 */

import { supabase } from './supabase';

// ─── Row types ────────────────────────────────────────────────────────────────

export interface Profile {
  id:              string;
  username?:       string;
  current_weight?: number;
  goal_weight?:    number;
  height_cm?:      number;
  goal?:           string;
  activity_level?: string;
  unit_system?:    string;
  age?:            number;
  gender?:         string;
  body_fat?:       number;
  created_at?:     string;
}

export interface FoodLog {
  id?:       string;
  user_id:   string;
  food_name: string;
  calories:  number;
  protein:   number;
  carbs:     number;
  fat:       number;
  meal_type: string;
  logged_at?: string;
}

export interface LogExerciseDetail {
  exercise_id: string;
  name:        string;
  muscle:      string;
  unilateral?: boolean;     // true when logged with separate left / right sides
  sets: Array<{
    type:      string;
    weight:    string;      // left side for unilateral exercises
    reps:      string;
    r_weight?: string;      // right side (unilateral only)
    r_reps?:   string;
    is_pr?:    boolean;
  }>;
}

export interface WorkoutLog {
  id?:           string;
  user_id:       string;
  workout_name:  string;
  duration?:     number;
  exercises?:    number;
  total_volume?: number;
  template_id?:  string;
  sets_detail?:  LogExerciseDetail[];
  logged_at?:    string;
}

export interface RecoveryLog {
  id?:          string;
  user_id:      string;
  sleep_hours:  number;
  energy_level: number;
  soreness:     number;
  mood:         number;
  score:        number;
  logged_at?:   string;
}

// ─── Insert helpers ───────────────────────────────────────────────────────────

export async function insertFoodLog(
  log: Omit<FoodLog, 'id' | 'logged_at'> & { logged_at?: string },
): Promise<FoodLog> {
  const { data, error } = await supabase
    .from('food_logs')
    .insert({ ...log, logged_at: log.logged_at ?? new Date().toISOString() })
    .select()
    .single();
  if (error) throw error;
  return data as FoodLog;
}

export async function updateFoodLog(
  id: string,
  updates: Pick<FoodLog, 'calories' | 'protein' | 'carbs' | 'fat'>,
): Promise<void> {
  const { error } = await supabase.from('food_logs').update(updates).eq('id', id);
  if (error) throw error;
}

export async function deleteFoodLog(id: string): Promise<void> {
  const { error } = await supabase.from('food_logs').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchFoodLogsForDate(userId: string, date: Date): Promise<FoodLog[]> {
  const start = new Date(date); start.setHours(0, 0, 0, 0);
  const end   = new Date(date); end.setHours(23, 59, 59, 999);
  const { data, error } = await supabase
    .from('food_logs').select('*').eq('user_id', userId)
    .gte('logged_at', start.toISOString()).lte('logged_at', end.toISOString())
    .order('logged_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as FoodLog[];
}

export async function insertRecoveryLog(
  log: Omit<RecoveryLog, 'id' | 'logged_at'>,
): Promise<void> {
  const { error } = await supabase
    .from('recovery_logs')
    .insert({ ...log, logged_at: new Date().toISOString() });
  if (error) throw error;
}

export async function upsertProfile(
  profile: Partial<Profile> & { id: string },
): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .upsert(profile, { onConflict: 'id' });
  if (error) throw error;
}

/**
 * Every log row points at a profile, but only onboarding writes one. If that
 * background save failed, the account has none and every save fails. Create an
 * empty one if it is missing; an existing profile is left as it is.
 */
export async function ensureProfile(userId: string): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .upsert({ id: userId }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

export async function insertWorkoutLog(log: WorkoutLog & { logged_at: string }): Promise<void> {
  const logs = supabase.from('workout_logs');
  // A retry after a lost response updates the same draft's row, including any edits.
  const { error } = await (log.id ? logs.upsert(log) : logs.insert(log));
  if (error) throw error;
}

/** Your clock's minutes ahead of UTC, so the database knows which day it is where you are. */
export const utcOffset = () => -new Date().getTimezoneOffset();

export type DailyGoal = 'recovery' | 'nutrition' | 'training';

/**
 * Claims a goal's 100 XP. The database pays each goal once a day, and only when
 * something was logged for it today. Returns the XP it paid: 0 if it already had.
 */
export async function claimDailyGoal(goal: DailyGoal): Promise<number> {
  const { data, error } = await supabase.rpc('claim_daily_goal', { goal, utc_offset: utcOffset() });
  if (error) throw error;
  return Number(data ?? 0);
}

// ─── Exercise Favorites ───────────────────────────────────────────────────────

export interface ExerciseFavorite {
  id?:         string;
  user_id:     string;
  exercise_id: string;
  created_at?: string;
}

export async function fetchFavoriteIds(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('exercise_favorites')
    .select('exercise_id')
    .eq('user_id', userId);
  if (error) throw error;
  return (data ?? []).map((r: { exercise_id: string }) => r.exercise_id);
}

export async function addFavorite(userId: string, exerciseId: string): Promise<void> {
  const { error } = await supabase
    .from('exercise_favorites')
    .insert({ user_id: userId, exercise_id: exerciseId });
  if (error && error.code !== '23505') throw error; // ignore duplicate
}

export async function removeFavorite(userId: string, exerciseId: string): Promise<void> {
  const { error } = await supabase
    .from('exercise_favorites')
    .delete()
    .eq('user_id', userId)
    .eq('exercise_id', exerciseId);
  if (error) throw error;
}

// ─── Query helpers ────────────────────────────────────────────────────────────

/** Returns the profile row for `userId`, or null if it doesn't exist yet. */
export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Returns all food_logs rows logged today (local midnight → now) for `userId`. */
export async function fetchTodayFoodLogs(userId: string): Promise<FoodLog[]> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const { data, error } = await supabase
    .from('food_logs')
    .select('*')
    .eq('user_id', userId)
    .gte('logged_at', start.toISOString())
    .order('logged_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as FoodLog[];
}

/** Returns the most-recent recovery_log for `userId`, or null if none exists. */
export async function fetchLatestRecoveryLog(userId: string): Promise<RecoveryLog | null> {
  const { data, error } = await supabase
    .from('recovery_logs')
    .select('*')
    .eq('user_id', userId)
    .order('logged_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Sums all xp_logs rows for `userId` and returns the total XP earned. */
export async function fetchTotalXP(userId: string): Promise<number> {
  const { data, error } = await supabase
    .from('xp_logs')
    .select('amount')
    .eq('user_id', userId);
  if (error) throw error;
  return (data ?? []).reduce((sum: number, r: { amount: number }) => sum + r.amount, 0);
}

// ─── Workout Templates ────────────────────────────────────────────────────────

// Shape of each exercise stored in the workout_templates.exercises JSONB column
export interface TemplateExerciseJson {
  exercise_id:  string;
  name:         string;
  muscle:       string;
  sort_order:   number;
  prev_weight?: number | null;
  prev_reps?:   number | null;
  unilateral?:  boolean;
}

export interface WorkoutTemplate {
  id:                  string;
  user_id:             string;
  name:                string;
  exercises?:          TemplateExerciseJson[];
  estimated_duration?: number;
  last_performed?:     string;
  created_at?:         string;
}

export interface WorkoutTemplateWithExercises extends WorkoutTemplate {
  exercises: TemplateExerciseJson[];
}

export async function fetchWorkoutTemplates(
  userId: string,
): Promise<WorkoutTemplateWithExercises[]> {
  const { data, error } = await supabase
    .from('workout_templates')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((t: any) => ({
    ...t,
    exercises: Array.isArray(t.exercises) ? t.exercises : [],
  })) as WorkoutTemplateWithExercises[];
}

export async function fetchWorkoutTemplateById(
  templateId: string,
): Promise<WorkoutTemplateWithExercises | null> {
  const { data, error } = await supabase
    .from('workout_templates')
    .select('*')
    .eq('id', templateId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    ...data,
    exercises: Array.isArray((data as any).exercises) ? (data as any).exercises : [],
  } as WorkoutTemplateWithExercises;
}

export async function saveWorkoutTemplate(
  userId: string,
  name: string,
  exercises: Array<{
    exerciseId: string;
    name:       string;
    muscle:     string;
    prevWeight: number;
    prevReps:   number;
    sortOrder:  number;
    unilateral?: boolean;
  }>,
): Promise<WorkoutTemplate> {
  const exercisesJson: TemplateExerciseJson[] = exercises.map(ex => ({
    exercise_id:  ex.exerciseId,
    name:         ex.name,
    muscle:       ex.muscle,
    sort_order:   ex.sortOrder,
    prev_weight:  ex.prevWeight || null,
    prev_reps:    ex.prevReps   || null,
    ...(ex.unilateral ? { unilateral: true } : {}),
  }));

  const { data, error } = await supabase
    .from('workout_templates')
    .insert({ user_id: userId, name, exercises: exercisesJson })
    .select()
    .single();
  if (error) throw error;
  return data as WorkoutTemplate;
}

/** Saves an edited workout: its name and its lifts, in order. When it was last done stays as it is. */
export async function updateWorkoutTemplate(id: string, name: string, exercises: TemplateExerciseJson[]): Promise<void> {
  const { data, error } = await supabase
    .from('workout_templates')
    .update({ name, exercises: exercises.map((ex, i) => ({ ...ex, sort_order: i })) })
    .eq('id', id)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('This workout is no longer saved');
}

export async function updateTemplateProgress(
  templateId: string,
  updates: Array<{ exerciseId: string; prevWeight: number; prevReps: number }>,
): Promise<void> {
  const { data, error: fetchErr } = await supabase
    .from('workout_templates')
    .select('exercises')
    .eq('id', templateId)
    .single();
  if (fetchErr) throw fetchErr;

  const current: TemplateExerciseJson[] = Array.isArray(data?.exercises) ? data.exercises : [];
  const updated = current.map(ex => {
    const u = updates.find(u => u.exerciseId === ex.exercise_id);
    if (!u) return ex;
    return { ...ex, prev_weight: u.prevWeight || null, prev_reps: u.prevReps || null };
  });

  const { error: updateErr } = await supabase
    .from('workout_templates')
    .update({ exercises: updated, last_performed: new Date().toISOString() })
    .eq('id', templateId);
  if (updateErr) throw updateErr;
}

/** Fetches the most-recent workout_log whose name matches `workoutName` for `userId`. */
export async function fetchLastWorkoutLogByName(
  userId: string,
  workoutName: string,
): Promise<WorkoutLog | null> {
  const { data, error } = await supabase
    .from('workout_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('workout_name', workoutName)
    .order('logged_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Past sessions keep their history: their template_id just goes empty. */
export async function deleteWorkoutTemplate(id: string): Promise<void> {
  const { error } = await supabase
    .from('workout_templates')
    .delete()
    .eq('id', id);
  if (error) throw error;
}

export async function deleteWorkoutLog(id: string): Promise<void> {
  const { error } = await supabase
    .from('workout_logs')
    .delete()
    .eq('id', id);
  if (error) throw error;
}

export async function fetchRecentWorkoutLogs(
  userId: string,
  limit = 3,
): Promise<WorkoutLog[]> {
  const { data, error } = await supabase
    .from('workout_logs')
    .select('*')
    .eq('user_id', userId)
    .order('logged_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as WorkoutLog[];
}

// ─── Custom Exercises ─────────────────────────────────────────────────────────

export interface CustomExercise {
  id:                   string;
  user_id:              string;
  name:                 string;
  primary_muscle_group?: string;
  equipment_type?:      string;
  notes?:               string;
  created_at?:          string;
}

export async function fetchCustomExercises(userId: string): Promise<CustomExercise[]> {
  const { data, error } = await supabase
    .from('custom_exercises')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as CustomExercise[];
}

export async function insertCustomExercise(
  ex: Omit<CustomExercise, 'id' | 'created_at'>,
): Promise<CustomExercise> {
  const { data, error } = await supabase
    .from('custom_exercises')
    .insert(ex)
    .select()
    .single();
  if (error) throw error;
  return data as CustomExercise;
}

// ─── Weight history ───────────────────────────────────────────────────────────

export interface WeightLog {
  id?:        string;
  user_id:    string;
  weight_lbs: number;
  logged_at?: string;
}

/** Records a weigh-in and keeps the profile's current weight in sync. */
export async function logWeight(userId: string, weightLbs: number): Promise<void> {
  // Profile first, so the current weight is saved even if history can't be
  await upsertProfile({ id: userId, current_weight: weightLbs });
  const { error } = await supabase
    .from('weight_logs')
    .insert({ user_id: userId, weight_lbs: weightLbs, logged_at: new Date().toISOString() });
  if (error) throw error;
}

// ─── History (for Progress / streaks / badges) ────────────────────────────────

const sinceIso = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

export async function fetchWeightLogsSince(userId: string, days: number): Promise<WeightLog[]> {
  const { data, error } = await supabase
    .from('weight_logs').select('weight_lbs, logged_at')
    .eq('user_id', userId).gte('logged_at', sinceIso(days))
    .order('logged_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(r => ({ ...r, user_id: userId, weight_lbs: Number(r.weight_lbs) }));
}

/** Oldest first. Read newest first, so the server's row limit only ever drops the oldest. */
export async function fetchFoodLogsSince(userId: string, days: number): Promise<FoodLog[]> {
  const { data, error } = await supabase
    .from('food_logs').select('food_name, calories, protein, carbs, fat, meal_type, logged_at')
    .eq('user_id', userId).gte('logged_at', sinceIso(days))
    .order('logged_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).reverse().map(r => ({
    ...r, user_id: userId,
    protein: Number(r.protein), carbs: Number(r.carbs), fat: Number(r.fat),
  })) as FoodLog[];
}

/** `retry` false: with no signal it fails right away, for when somebody is waiting for the answer. */
export async function fetchWorkoutLogsSince(userId: string, days: number, { retry = true } = {}): Promise<WorkoutLog[]> {
  const { data, error } = await supabase
    .from('workout_logs').select('id, workout_name, duration, total_volume, sets_detail, logged_at')
    .eq('user_id', userId).gte('logged_at', sinceIso(days))
    .order('logged_at', { ascending: true })
    .retry(retry);
  if (error) throw error;
  return (data ?? []).map(r => ({ ...r, user_id: userId })) as WorkoutLog[];
}

export async function fetchRecoveryLogsSince(userId: string, days: number): Promise<RecoveryLog[]> {
  const { data, error } = await supabase
    .from('recovery_logs').select('sleep_hours, energy_level, soreness, mood, score, logged_at')
    .eq('user_id', userId).gte('logged_at', sinceIso(days))
    .order('logged_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(r => ({
    ...r, user_id: userId, sleep_hours: Number(r.sleep_hours), score: Number(r.score),
  })) as RecoveryLog[];
}
