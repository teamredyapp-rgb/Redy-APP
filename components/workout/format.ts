/**
 * Pure helpers for the workout logger: set types, which set is next, how long is
 * left and the summary copy. Nothing here renders.
 */

import { setVolume, topWeight } from '@/lib/sets';
import type { SetType, WorkSet, WorkoutExercise } from '@/lib/workoutContext';
import type { Palette } from '@/theme';

export const SET_TYPE_ORDER: SetType[] = ['W', 'A', 'WS', 'DS', 'BO'];

export const SET_TYPES: Record<SetType, { label: string; desc: string; color: (c: Palette) => string }> = {
  W:  { label: 'Warm-up',     desc: 'Light sets to get your joints ready', color: c => c.sky },
  A:  { label: 'Acclimation', desc: 'Building up to your working weight', color: c => c.warn },
  WS: { label: 'Working set', desc: 'Your main, hard sets', color: c => c.accent },
  DS: { label: 'Drop set',    desc: 'Lower the weight after reaching failure', color: c => c.danger },
  BO: { label: 'Back-off',    desc: 'Lighter sets after your heavy work', color: c => c.violet },
};

/** Reps you had left, 0 to 5 or more: what it means and its colour. */
export const RIR: readonly { label: string; words: string; color: (c: Palette) => string }[] = [
  { label: '0', words: 'Nothing left', color: c => c.danger },
  { label: '1', words: '1 more in you', color: c => c.orange },
  { label: '2', words: '2 more in you', color: c => c.warn },
  { label: '3', words: '3 more in you', color: c => c.good },
  { label: '4', words: '4 more in you', color: c => c.good },
  { label: '5+', words: '5 or more in you', color: c => c.sky },
];

export function fmtRestWords(sec: number): string {
  const s = Math.round(sec);
  if (s < 60) return `${s} sec`;
  const m = Math.floor(s / 60), r = s % 60;
  return r > 0 ? `${m} min ${r} sec` : `${m} min`;
}

// ─── Where you are ─────────────────────────────────────────────────────────────

const openSet = (ex: WorkoutExercise) => ex.sets.findIndex(s => !s.done);
export const isDone = (ex: WorkoutExercise) => openSet(ex) < 0;

/** The next lift with sets to do, going round from the one after `uid`. Never `uid` itself. */
export function nextLift(exs: readonly WorkoutExercise[], uid: string): WorkoutExercise | null {
  const at = exs.findIndex(e => e.uid === uid);
  return [...exs.slice(at + 1), ...exs.slice(0, Math.max(0, at))].find(e => !isDone(e)) ?? null;
}

/**
 * The lift on screen: the one you picked, or the one you did a set of last, or the
 * one after it when that one is finished. `index` is its set to do, or -1 for none left.
 */
export function liftInFocus(exs: readonly WorkoutExercise[], picked: string | null): { ex: WorkoutExercise; index: number } | null {
  if (exs.length === 0) return null;
  const chosen = exs.find(e => e.uid === picked);
  if (chosen) return { ex: chosen, index: openSet(chosen) };
  const lastDone = (e: WorkoutExercise) => Math.max(0, ...e.sets.map(s => (s.done ? s.doneAt ?? 0 : 0)));
  const recent = exs.reduce((a, b) => (lastDone(b) > lastDone(a) ? b : a));
  const ex = isDone(recent) ? nextLift(exs, recent.uid) ?? recent : recent;
  return { ex, index: openSet(ex) };
}

/** Seconds a set takes with its rest, before this workout has shown its own pace. */
const PACE = 160;

export function minutesLeft(setsLeft: number, setsDone: number, seconds: number): number {
  const own = setsDone > 0 ? Math.min(240, Math.max(90, seconds / setsDone)) : PACE;
  const pace = PACE + (own - PACE) * Math.min(1, setsDone / 8);
  return Math.max(1, Math.round((setsLeft * pace) / 60));
}

/** One tap on + or −: 5 lb, or 2.5 lb with the light weights. */
export function stepWeight(value: string, by: 1 | -1): string {
  const now = parseFloat(value) || 0;
  const step = now < 30 || (by < 0 && now === 30) ? 2.5 : 5;
  return String(Math.max(0, Math.round((now + by * step) * 100) / 100));
}

export const stepReps = (value: string, by: 1 | -1) => String(Math.min(999, Math.max(0, (parseInt(value, 10) || 0) + by)));

// ─── Sets ──────────────────────────────────────────────────────────────────────

/** Heaviest weight in a set, counting the right side for one-sided exercises. */
export const setTop = (ex: WorkoutExercise, s: WorkSet) => topWeight(s.weight, ex.unilateral ? s.rWeight : undefined);

export const countDone = (exs: readonly WorkoutExercise[]) => exs.reduce((n, ex) => n + ex.sets.filter(s => s.done).length, 0);

/** Pounds moved in finished sets, both sides for one-sided exercises. */
export const volumeOf = (exs: readonly WorkoutExercise[]) => exs.reduce((sum, ex) => sum + ex.sets
  .filter(s => s.done)
  .reduce((v, s) => v + setVolume(s.weight, s.reps, ex.unilateral ? s.rWeight : undefined, ex.unilateral ? s.rReps : undefined), 0), 0);

/** The heaviest finished set, the one with most reps when two weigh the same. */
export function bestSet(ex: WorkoutExercise): WorkSet | null {
  const score = (s: WorkSet) => setTop(ex, s) * 1000 + (parseInt(s.reps, 10) || 0);
  const done = ex.sets.filter(s => s.done);
  const working = done.filter(s => s.type !== 'W');
  return (working.length ? working : done).reduce<WorkSet | null>((a, b) => (!a || score(b) > score(a) ? b : a), null);
}

/** What to write for a set: one number a side where the two sides differ, "30/25". */
export function setNumbers(ex: WorkoutExercise, s: Pick<WorkSet, 'weight' | 'reps' | 'rWeight' | 'rReps'>): { weight: string; reps: string } {
  const both = (l: string, r: string | undefined) => (ex.unilateral && r && r !== l ? `${l || 0}/${r}` : l || '0');
  return { weight: both(s.weight, s.rWeight), reps: both(s.reps, s.rReps) };
}

/** True when the set has something worth logging: reps on either side. */
export function hasReps(ex: WorkoutExercise, s: Pick<WorkSet, 'reps' | 'rReps'>): boolean {
  return (parseInt(s.reps, 10) || 0) > 0 || (!!ex.unilateral && (parseInt(s.rReps ?? '', 10) || 0) > 0);
}

// ─── Summary ───────────────────────────────────────────────────────────────────

/** Average gap between finished sets of the same exercise, ignoring breaks over 10 minutes. */
export function avgRestSec(exs: readonly WorkoutExercise[]): number | null {
  const gaps: number[] = [];
  for (const ex of exs) {
    const done = ex.sets.filter(s => s.done && s.doneAt !== null).map(s => s.doneAt as number).sort((a, b) => a - b);
    for (let i = 1; i < done.length; i++) {
      const gap = (done[i] - done[i - 1]) / 1000;
      if (gap > 0 && gap < 600) gaps.push(gap);
    }
  }
  if (gaps.length === 0) return null;
  return gaps.reduce((a, b) => a + b, 0) / gaps.length;
}

const THINGS: readonly [lbs: number, name: string][] = [
  [300_000, 'a blue whale'], [12_000, 'an elephant'], [3_000, 'a small car'], [900, 'a grand piano'], [150, 'a refrigerator'],
];

/** "You lifted a grand piano, 12 times over." Or somebody else did. */
export function liftedLine(lbs: number, setsDone: number, who = 'You'): string {
  // The heaviest thing you lifted at least twice reads better than 1.2 of a bigger one
  const [weight, name] = THINGS.find(([w]) => lbs >= w * 2) ?? THINGS[THINGS.length - 1];
  const times = Math.floor(lbs / weight);
  if (times >= 2) return `${who} lifted ${name}, ${times === 2 ? 'twice' : `${times} times`} over.`;
  if (times === 1) return `${who} lifted ${name}.`;
  return setsDone === 1 ? 'One set in the books.' : `${setsDone} sets in the books.`;
}
