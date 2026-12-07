/**
 * Pure helpers for the workout logger: set types, number formatting, PR maths
 * and the summary copy. Nothing here renders.
 */

import { setVolume, topWeight } from '@/lib/sets';
import type { SetType, WorkSet, WorkoutExercise } from '@/lib/workoutContext';

export const SET_TYPE_ORDER: SetType[] = ['W', 'A', 'WS', 'DS', 'BO'];

export const SET_TYPES: Record<SetType, { label: string; desc: string }> = {
  W:  { label: 'Warm-up',     desc: 'Light sets to get your joints ready' },
  A:  { label: 'Acclimation', desc: 'Building up to your working weight' },
  WS: { label: 'Working set', desc: 'Your main, hard sets' },
  DS: { label: 'Drop set',    desc: 'Lower the weight after reaching failure' },
  BO: { label: 'Back-off',    desc: 'Lighter sets after your heavy work' },
};

/** What each RIR value means, shown next to the picker. */
export const RIR_LABELS = ['Failure', '1 left', '2 left', '3 left', '4 left', '5 or more left'];

export function fmtDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Rest as a clock (1:05) so the digits don't jump. */
export function fmtRestClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtRestWords(sec: number): string {
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60), r = s % 60;
  return r > 0 ? `${m}m ${r}s` : `${m}m`;
}

export function fmtVolume(vol: number): string {
  if (vol >= 1000) return `${(vol / 1000).toFixed(1)}k lbs`;
  return `${Math.round(vol)} lbs`;
}

/** "5" or "2.5": whole numbers stay whole. */
export function fmtDiff(now: number, before: number): string {
  return (now - before).toFixed(before % 1 === 0 && now % 1 === 0 ? 0 : 1);
}

export function funComparison(lbs: number): string {
  if (lbs >= 300000) return `${(lbs / 300000).toFixed(1)}× a blue whale`;
  if (lbs >= 12000) return `${(lbs / 12000).toFixed(1)}× an elephant`;
  if (lbs >= 3000) return `${(lbs / 3000).toFixed(1)}× a small car`;
  if (lbs >= 900) return `${(lbs / 900).toFixed(1)}× a grand piano`;
  if (lbs >= 150) return `${(lbs / 150).toFixed(1)}× a refrigerator`;
  return `${Math.round(lbs)} lbs`;
}

/** Average gap between finished sets of the same exercise, ignoring breaks over 10 minutes. */
export function avgRestSec(exs: WorkoutExercise[]): number | null {
  const gaps: number[] = [];
  for (const ex of exs) {
    const done = ex.sets.filter(s => s.done && s.doneAt !== null);
    for (let i = 1; i < done.length; i++) {
      const gap = ((done[i].doneAt as number) - (done[i - 1].doneAt as number)) / 1000;
      if (gap > 0 && gap < 600) gaps.push(gap);
    }
  }
  if (gaps.length === 0) return null;
  return gaps.reduce((a, b) => a + b, 0) / gaps.length;
}

export function motivationalText(exs: WorkoutExercise[], prCount: number): string {
  const muscles = [...new Set(exs.map(e => e.muscle))];
  const focus = muscles.length === 1 ? muscles[0] : muscles.slice(0, 2).join(' and ');
  if (prCount > 1) return `${prCount} personal records. ${focus} is getting stronger.`;
  if (prCount === 1) return `A personal record. That ${focus.toLowerCase()} session was the real deal.`;
  const setsDone = countDone(exs);
  if (setsDone === 0) return 'Showing up is half the battle.';
  if (setsDone >= 15) return `${setsDone} sets logged. ${focus} worked hard today.`;
  return `Solid session. ${focus} training locked in.`;
}

// ─── Sets ──────────────────────────────────────────────────────────────────────

/** Heaviest weight in a set, counting the right side for one-sided exercises. */
export const setTop = (ex: WorkoutExercise, s: WorkSet) => topWeight(s.weight, ex.unilateral ? s.rWeight : undefined);

export const countDone = (exs: WorkoutExercise[]) => exs.reduce((n, ex) => n + ex.sets.filter(s => s.done).length, 0);

/** Pounds moved in finished sets, both sides for one-sided exercises. */
export const volumeOf = (exs: WorkoutExercise[]) => exs.reduce((sum, ex) => sum + ex.sets
  .filter(s => s.done)
  .reduce((v, s) => v + setVolume(s.weight, s.reps, ex.unilateral ? s.rWeight : undefined, ex.unilateral ? s.rReps : undefined), 0), 0);

/** Heaviest finished set in this workout, for the live PR check. */
export const bestDone = (ex: WorkoutExercise) =>
  Math.max(0, ...ex.sets.filter(s => s.done).map(s => setTop(ex, s)));

/** The best to beat: this workout's heaviest finished set or last time's weight. */
export const refBest = (ex: WorkoutExercise) => Math.max(bestDone(ex), parseFloat(ex.prevWeight) || 0);

export interface Ghost { weight: string; reps: string }

/**
 * The numbers an empty field suggests (and fills in when the set is logged):
 * the nearest earlier set of this exercise, or last session's numbers for the first.
 */
export function ghostFor(ex: WorkoutExercise, index: number): Ghost {
  let weight = '', reps = '';
  for (let i = index - 1; i >= 0 && (!weight || !reps); i--) {
    if (!weight && ex.sets[i].weight) weight = ex.sets[i].weight;
    if (!reps && ex.sets[i].reps) reps = ex.sets[i].reps;
  }
  return { weight: weight || ex.prevWeight, reps: reps || ex.prevReps };
}

/** True when the set has something worth logging: reps on either side. */
export function hasReps(ex: WorkoutExercise, s: Pick<WorkSet, 'reps' | 'rReps'>): boolean {
  return (parseInt(s.reps, 10) || 0) > 0 || (!!ex.unilateral && (parseInt(s.rReps ?? '', 10) || 0) > 0);
}
