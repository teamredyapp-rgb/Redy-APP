/**
 * What your finished workouts say about one lift: the sets you did last time, the
 * best you have ever done and where you started. Lifts are matched by name.
 */

import { useMemo } from 'react';

import type { LogExerciseDetail, WorkoutLog } from './database';
import { useProgress } from './progressData';
import { beats, bestSide, type Best } from './sets';
import type { SetsToDo, SetType, WorkSet, WorkoutExercise } from './workoutContext';

export type { Best };

export interface LiftPast {
  exId: string;
  name: string;
  muscle: string;
  /** Every set of the last time you did it, warm-ups too. */
  last: LogExerciseDetail['sets'];
  lastAt: string;
  lastBest: Best;
  best: Best;
  /** The best set of the very first time. */
  first: Best;
  firstAt: string;
  /** How many workouts it was in. */
  times: number;
}

export type LiftHistory = ReadonlyMap<string, LiftPast>;

const int = (v: string | undefined) => parseInt(v ?? '', 10) || 0;
const key = (name: string) => name.trim().toLowerCase();

function bestOf(sets: LogExerciseDetail['sets']): Best | null {
  let best: Best | null = null;
  for (const s of sets) {
    const set = bestSide(s.weight, s.reps, s.r_weight, s.r_reps);
    if (s.type !== 'W' && set.reps > 0 && (!best || beats(set, best))) best = set;
  }
  return best;
}

/** `workouts` is oldest first. */
export function buildHistory(workouts: readonly WorkoutLog[]): LiftHistory {
  const map = new Map<string, LiftPast>();
  for (const w of workouts) {
    if (!w.logged_at) continue;
    for (const ex of (w.sets_detail ?? []) as LogExerciseDetail[]) {
      const best = bestOf(ex.sets);
      if (!best) continue;
      const past = map.get(key(ex.name));
      map.set(key(ex.name), {
        exId: ex.exercise_id,
        name: ex.name,
        muscle: ex.muscle,
        last: ex.sets,
        lastAt: w.logged_at,
        lastBest: best,
        best: past && !beats(best, past.best) ? past.best : best,
        first: past?.first ?? best,
        firstAt: past?.firstAt ?? w.logged_at,
        times: (past?.times ?? 0) + 1,
      });
    }
  }
  return map;
}

export const pastOf = (history: LiftHistory, name: string) => history.get(key(name));

export function useLiftHistory(): LiftHistory {
  const { data } = useProgress();
  return useMemo(() => buildHistory(data?.workouts ?? []), [data?.workouts]);
}

const TYPES: readonly string[] = ['W', 'A', 'WS', 'DS', 'BO'] satisfies SetType[];

/** As many sets, of the same kinds, as the last time. Nothing for a lift you have never done. */
export function setsLikeLastTime(past: LiftPast | undefined): SetsToDo {
  if (!past) return {};
  return { setCount: past.last.length, setTypes: past.last.map(s => (TYPES.includes(s.type) ? s.type as SetType : 'WS')) };
}

// ─── The set in front of you ───────────────────────────────────────────────────

/** The right side is only there for a one-sided lift. Empty means the same as the left. */
export interface Numbers { weight: string; reps: string; rWeight?: string; rReps?: string }

/** The same set last time: "Last time 175 lb × 6 reps". */
export function lastTime(ex: WorkoutExercise, index: number, past: LiftPast | undefined): Numbers | null {
  const same = past?.last[index] ?? past?.last[past.last.length - 1];
  if (same && int(same.reps) > 0) return { weight: same.weight, reps: same.reps, rWeight: same.r_weight, rReps: same.r_reps };
  return ex.prevWeight || ex.prevReps ? { weight: ex.prevWeight, reps: ex.prevReps } : null;
}

/**
 * The numbers a set starts with, and takes if you log it as it is: the set you just
 * did, or the same set last time. A warm-up says nothing about the set after it.
 */
export function suggestion(ex: WorkoutExercise, index: number, past: LiftPast | undefined): Numbers {
  const type = ex.sets[index]?.type;
  /** Both sides come from one set. The same on both sides says only the left, so the right follows what you change there. */
  const from = (left: 'weight' | 'reps', right: 'rWeight' | 'rReps'): [string, string] => {
    let set: Numbers | null = lastTime(ex, index, past);
    for (let i = index - 1; i >= 0; i--) {
      const s = ex.sets[i];
      if (s.type === 'W' && type !== 'W') break;
      if (s[left] || (ex.unilateral && s[right])) { set = s; break; }
    }
    const l = set?.[left] ?? '', r = (ex.unilateral && set?.[right]) || '';
    return [l, r === l ? '' : r];
  };
  const [weight, rWeight] = from('weight', 'rWeight');
  const [reps, rReps] = from('reps', 'rReps');
  return { weight, reps, rWeight, rReps };
}

/** The set with the numbers you left alone filled in: what is on screen is what gets logged. */
export function filled(ex: WorkoutExercise, set: WorkSet, suggested: Numbers): WorkSet {
  const weight = set.weight || suggested.weight, reps = set.reps || suggested.reps;
  if (!ex.unilateral) return { ...set, weight, reps };
  return { ...set, weight, reps, rWeight: set.rWeight || suggested.rWeight || weight, rReps: set.rReps || suggested.rReps || reps };
}

// ─── Records ───────────────────────────────────────────────────────────────────

/** What a set beat your best by: pounds, or reps with the same weight. */
export type SetRecord = { lb: number } | { reps: number };

/** The best to beat when the workout began, from your history or the numbers the workout was started with. */
export function bestBefore(ex: WorkoutExercise, past: LiftPast | undefined): Best | null {
  const plan = { weight: parseFloat(ex.prevWeight) || 0, reps: int(ex.prevReps) };
  if (past) return plan.weight > past.best.weight ? plan : past.best;
  return plan.weight > 0 || plan.reps > 0 ? plan : null;
}

/** What a set counts for: its better side, when the sides are logged one by one. */
export const numbersOf = (ex: WorkoutExercise, s: WorkSet): Best =>
  (ex.unilateral ? bestSide(s.weight, s.reps, s.rWeight, s.rReps) : bestSide(s.weight, s.reps));

/** How far `set` goes past `best`, which it beats. */
const beyond = (set: Best, best: Best): SetRecord => (set.weight > best.weight
  ? { lb: Math.round((set.weight - best.weight) * 100) / 100 }
  : { reps: set.reps - best.reps });

/** Every finished set that was a record when it was done, by set id. The first time you do a lift sets no records. */
export function recordsOf(ex: WorkoutExercise, past: LiftPast | undefined): Map<string, SetRecord> {
  const records = new Map<string, SetRecord>();
  let best = bestBefore(ex, past);
  if (!best) return records;
  const inOrder = ex.sets.filter(s => s.done && s.type !== 'W').sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0));
  for (const s of inOrder) {
    const set = numbersOf(ex, s);
    if (set.reps === 0 || !beats(set, best)) continue;
    records.set(s.id, beyond(set, best));
    best = set;
  }
  return records;
}

/** "5 lb" or "1 rep". */
export const recordSize = (r: SetRecord) => ('lb' in r ? `${r.lb} lb` : `${r.reps} ${r.reps === 1 ? 'rep' : 'reps'}`);

/** The best record of this workout, measured from your best before it began. */
export function topRecord(ex: WorkoutExercise, past: LiftPast | undefined): { set: WorkSet; size: SetRecord } | null {
  const before = bestBefore(ex, past);
  const id = [...recordsOf(ex, past).keys()].pop();
  const set = ex.sets.find(s => s.id === id);
  return before && set ? { set, size: beyond(numbersOf(ex, set), before) } : null;
}

/** "up 5 lb" or "1 more rep". */
export const recordWords = (r: SetRecord) => ('lb' in r ? `up ${r.lb} lb` : `${r.reps} more ${r.reps === 1 ? 'rep' : 'reps'}`);
