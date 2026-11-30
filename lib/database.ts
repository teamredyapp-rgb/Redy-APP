/**
 * database.ts — Table types, SQL schema, and insert helpers.
 *
 * SETUP: Run the SQL block below once in the Supabase SQL editor
 * (https://supabase.com/dashboard → project → SQL Editor → New query).
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * SQL SCHEMA
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * create table if not exists profiles (
 *   id             uuid primary key default gen_random_uuid(),
 *   username       text,
 *   current_weight numeric(5,2),
 *   goal_weight    numeric(5,2),
 *   height_cm      numeric(5,1),
 *   goal           text,
 *   activity_level text,
 *   created_at     timestamptz default now()
 * );
 *
 * create table if not exists food_logs (
 *   id         uuid primary key default gen_random_uuid(),
 *   user_id    uuid references profiles(id) on delete cascade,
 *   food_name  text        not null,
 *   calories   integer     not null,
 *   protein    numeric(6,1) not null,
 *   carbs      numeric(6,1) not null,
 *   fat        numeric(6,1) not null,
 *   meal_type  text        not null,
 *   logged_at  timestamptz default now()
 * );
 *
 * create table if not exists workout_logs (
 *   id            uuid primary key default gen_random_uuid(),
 *   user_id       uuid references profiles(id) on delete cascade,
 *   workout_name  text    not null,
 *   duration      integer,
 *   exercises     integer,
 *   logged_at     timestamptz default now()
 * );
 *
 * create table if not exists recovery_logs (
 *   id            uuid primary key default gen_random_uuid(),
 *   user_id       uuid references profiles(id) on delete cascade,
 *   sleep_hours   numeric(4,1) not null,
 *   energy_level  integer      not null,
 *   soreness      integer      not null,
 *   mood          integer      not null,
 *   score         numeric(4,1) not null,
 *   logged_at     timestamptz default now()
 * );
 *
 * create table if not exists xp_logs (
 *   id         uuid primary key default gen_random_uuid(),
 *   user_id    uuid references profiles(id) on delete cascade,
 *   amount     integer not null,
 *   source     text    not null,
 *   created_at timestamptz default now()
 * );
 *
 * create table if not exists exercise_favorites (
 *   id          uuid primary key default gen_random_uuid(),
 *   user_id     uuid references profiles(id) on delete cascade,
 *   exercise_id text not null,
 *   created_at  timestamptz default now(),
 *   unique(user_id, exercise_id)
 * );
 *
 * create table if not exists custom_exercises (
 *   id         uuid primary key default gen_random_uuid(),
 *   user_id    uuid references profiles(id) on delete cascade,
 *   name       text not null,
 *   muscle     text not null,
 *   equipment  text not null default 'Other',
 *   notes      text not null default '',
 *   created_at timestamptz default now()
 * );
 *
 * -- Enable Row Level Security (recommended once auth is added)
 * -- alter table profiles            enable row level security;
 * -- alter table food_logs           enable row level security;
 * -- alter table workout_logs        enable row level security;
 * -- alter table recovery_logs       enable row level security;
 * -- alter table xp_logs             enable row level security;
 * -- alter table exercise_favorites  enable row level security;
 * -- alter table custom_exercises    enable row level security;
 * ─────────────────────────────────────────────────────────────────────────────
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
  sets: Array<{
    type:    string;
    weight:  string;
    reps:    string;
    is_pr?:  boolean;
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

export interface XPLog {
  id?:        string;
  user_id:    string;
  amount:     number;
  source:     string;
  created_at?: string;
}

// ─── Dev placeholder — swap for supabase.auth.getUser() once auth is added ───

export const DEV_USER_ID = '00000000-0000-0000-0000-000000000001';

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

export async function insertWorkoutLog(
  log: Omit<WorkoutLog, 'id' | 'logged_at'>,
): Promise<void> {
  const { error } = await supabase
    .from('workout_logs')
    .insert({ ...log, logged_at: new Date().toISOString() });
  if (error) throw error;
}

export async function insertXPLog(
  log: Omit<XPLog, 'id' | 'created_at'>,
): Promise<void> {
  const { error } = await supabase
    .from('xp_logs')
    .insert({ ...log, created_at: new Date().toISOString() });
  if (error) throw error;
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
  }>,
): Promise<WorkoutTemplate> {
  const exercisesJson: TemplateExerciseJson[] = exercises.map(ex => ({
    exercise_id:  ex.exerciseId,
    name:         ex.name,
    muscle:       ex.muscle,
    sort_order:   ex.sortOrder,
    prev_weight:  ex.prevWeight || null,
    prev_reps:    ex.prevReps   || null,
  }));

  const { data, error } = await supabase
    .from('workout_templates')
    .insert({ user_id: userId, name, exercises: exercisesJson })
    .select()
    .single();
  if (error) throw error;
  return data as WorkoutTemplate;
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
