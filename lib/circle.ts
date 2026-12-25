/**
 * circle.ts — what you and your friends did: the workouts on a story now, and the
 * weekly board. Server side lives in lib/migrations/006_stories_and_weekly_board.sql.
 *
 * One shared store, like progressData: any screen can call `refreshCircle(userId)`
 * and every screen using `useCircle(userId)` updates. Which stories you have seen is
 * only kept on this phone.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo, useSyncExternalStore } from 'react';

import { utcOffset, type LogExerciseDetail, type WorkoutLog } from './database';
import { supabase } from './supabase';

/** How long a workout stays on a story. The database keeps to it too. */
export const STORY_HOURS = 24;

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface WorkoutStory {
  /** The workout's own id. */
  id: string;
  postedAt: string;
  workout: string;
  seconds: number;
  /** In pounds. */
  volume: number;
  lifts: LogExerciseDetail[];
}

/** Somebody with at least one workout on their story, oldest first. */
export interface Storyteller {
  id: string;
  name: string;
  stories: WorkoutStory[];
  seen: boolean;
}

export interface BoardRow {
  id: string;
  name: string;
  totalXP: number;
  xp: number;
  seconds: number;
  workouts: number;
  linkUps: number;
}

export type BoardMeasure = 'xp' | 'seconds' | 'linkUps';

/** The last story you saw of each person, by when it was posted. */
type Seen = Record<string, string>;

interface CircleState {
  uid: string | null;
  status: 'loading' | 'ready' | 'error';
  people: Omit<Storyteller, 'seen'>[];
  board: BoardRow[];
  seen: Seen;
}

// ─── Reading what the server sends ─────────────────────────────────────────────

const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');

/** Another person's phone wrote these, so anything that is not a lift with sets is left out. */
function readLifts(raw: unknown): LogExerciseDetail[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x): LogExerciseDetail[] => {
    if (!x || typeof x.name !== 'string' || !Array.isArray(x.sets)) return [];
    return [{
      exercise_id: text(x.exercise_id),
      name: x.name,
      muscle: text(x.muscle),
      ...(x.unilateral ? { unilateral: true } : {}),
      sets: x.sets.filter(Boolean).map((s: Record<string, unknown>) => ({
        type: text(s.type),
        weight: text(s.weight),
        reps: text(s.reps),
        ...(x.unilateral ? { r_weight: text(s.r_weight), r_reps: text(s.r_reps) } : {}),
        is_pr: !!s.is_pr,
      })),
    }];
  });
}

function readPeople(rows: Record<string, unknown>[]): CircleState['people'] {
  const people = new Map<string, CircleState['people'][number]>();
  for (const r of rows) {
    const id = String(r.user_id);
    const person = people.get(id) ?? { id, name: String(r.display_name ?? 'Athlete'), stories: [] };
    person.stories.push({
      id: String(r.workout_id),
      postedAt: String(r.posted_at),
      workout: String(r.workout_name ?? ''),
      seconds: Number(r.duration ?? 0),
      volume: Number(r.total_volume ?? 0),
      lifts: readLifts(r.sets_detail),
    });
    people.set(id, person);
  }
  return [...people.values()];
}

const readBoard = (rows: Record<string, unknown>[]): BoardRow[] => rows.map(r => ({
  id: String(r.id),
  name: String(r.display_name ?? 'Athlete'),
  totalXP: Number(r.total_xp ?? 0),
  xp: Number(r.week_xp ?? 0),
  seconds: Number(r.week_seconds ?? 0),
  workouts: Number(r.week_workouts ?? 0),
  linkUps: Number(r.week_linkups ?? 0),
}));

// ─── Shared store ──────────────────────────────────────────────────────────────

const EMPTY: CircleState = { uid: null, status: 'loading', people: [], board: [], seen: {} };
let state = EMPTY;
const listeners = new Set<() => void>();
const setState = (next: CircleState) => { state = next; listeners.forEach(l => l()); };

const seenKey = (uid: string) => `redy_stories_seen_${uid}`;

async function readSeen(uid: string): Promise<Seen> {
  try {
    return JSON.parse(await AsyncStorage.getItem(seenKey(uid)) ?? '{}') as Seen;
  } catch {
    return {};
  }
}

/** Goes up when you put a workout up or take it down: stories asked for before that are too old to show. */
let changes = 0;

/** Reloads the stories and the board. A failed refresh keeps what is already there. */
export async function refreshCircle(uid: string | null | undefined): Promise<void> {
  if (!uid) return;
  if (state.uid !== uid) setState({ ...EMPTY, uid, seen: await readSeen(uid) });
  const asked = changes;
  const [stories, board] = await Promise.all([
    supabase.rpc('friend_stories'),
    supabase.rpc('weekly_board', { utc_offset: utcOffset() }),
  ]);
  if (state.uid !== uid) return; // somebody else signed in meanwhile
  setState({
    ...state,
    status: board.error && state.board.length === 0 ? 'error' : 'ready',
    people: stories.error || asked !== changes ? state.people : readPeople(stories.data ?? []),
    board: board.error ? state.board : readBoard(board.data ?? []),
  });
}

/** Clears cached data (call on sign-out so the next account starts clean). */
export const resetCircle = () => setState(EMPTY);

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const getSnapshot = () => state;

const latest = (p: { stories: WorkoutStory[] }) => Date.parse(p.stories[p.stories.length - 1].postedAt);
const seenUpTo = (seen: Seen, id: string) => Date.parse(seen[id] ?? '') || 0;

/** The first one you have not seen, or the first of all. */
export function firstUnseen(person: Storyteller): number {
  const from = seenUpTo(state.seen, person.id);
  return Math.max(0, person.stories.findIndex(s => Date.parse(s.postedAt) > from));
}

/** Without what came down since the last load: a screen that stayed open still has it. */
export const stillUp = (people: readonly Storyteller[]): Storyteller[] => people
  .map(p => ({ ...p, stories: p.stories.filter(s => Date.now() - Date.parse(s.postedAt) < STORY_HOURS * 3_600_000) }))
  .filter(p => p.stories.length > 0);

export function useCircle(uid: string | null | undefined) {
  const all = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return useMemo(() => {
    const { status, people, board, seen } = uid && all.uid === uid ? all : EMPTY;
    const friends: Storyteller[] = people
      .filter(p => p.id !== uid)
      .map(p => ({ ...p, seen: latest(p) <= seenUpTo(seen, p.id) }))
      // New ones first, then whoever posted last
      .sort((a, b) => Number(a.seen) - Number(b.seen) || latest(b) - latest(a));
    const own = people.find(p => p.id === uid);
    return { status, board, friends, mine: own ? { ...own, seen: true } : null };
  }, [all, uid]);
}

// ─── Stories ───────────────────────────────────────────────────────────────────

export function markSeen(uid: string, personId: string, story: WorkoutStory) {
  if (state.uid !== uid || Date.parse(story.postedAt) <= seenUpTo(state.seen, personId)) return;
  const seen = { ...state.seen, [personId]: story.postedAt };
  setState({ ...state, seen });
  AsyncStorage.setItem(seenKey(uid), JSON.stringify(seen)).catch(() => {});
}

/** Your own story as you just changed it, without waiting for the next look at the server. */
function changeMine(uid: string, edit: (stories: WorkoutStory[]) => WorkoutStory[]) {
  changes += 1;
  if (state.uid !== uid) return;
  const stories = edit(state.people.find(p => p.id === uid)?.stories ?? []);
  const others = state.people.filter(p => p.id !== uid);
  setState({ ...state, people: stories.length > 0 ? [...others, { id: uid, name: 'You', stories }] : others });
}

/** Your friends see this workout for a day. Putting it up twice is the same as once. */
export async function putOnStory(uid: string, log: WorkoutLog): Promise<void> {
  const id = log.id!;
  const { error } = await supabase
    .from('workout_stories')
    .upsert({ workout_log_id: id }, { onConflict: 'workout_log_id', ignoreDuplicates: true });
  if (!error) {
    changeMine(uid, stories => [...stories.filter(s => s.id !== id), {
      id,
      postedAt: new Date().toISOString(),
      workout: log.workout_name,
      seconds: log.duration ?? 0,
      volume: Number(log.total_volume ?? 0),
      lifts: log.sets_detail ?? [],
    }]);
  }
  void refreshCircle(uid); // after an error too: it may have arrived, and only the answer got lost
  if (error) throw error;
}

export async function takeOffStory(uid: string, workoutId: string): Promise<void> {
  const { error } = await supabase.from('workout_stories').delete().eq('workout_log_id', workoutId);
  if (!error) changeMine(uid, stories => stories.filter(s => s.id !== workoutId));
  void refreshCircle(uid);
  if (error) throw error;
}

// ─── The board ─────────────────────────────────────────────────────────────────

export interface Placed { row: BoardRow; value: number; /** Null with nothing to show yet this week. */ place: number | null }

/** Most first. The same amount is the same place. */
export function rankBoard(board: readonly BoardRow[], by: BoardMeasure): Placed[] {
  return board
    .map(row => ({ row, value: row[by], place: row[by] > 0 ? 1 + board.filter(o => o[by] > row[by]).length : null }))
    .sort((a, b) => b.value - a.value || b.row.totalXP - a.row.totalXP || a.row.name.localeCompare(b.row.name));
}

/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}
