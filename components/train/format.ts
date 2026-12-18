/** Text formatting for the Train tab: durations, volume and dates. */

import { EXERCISES } from '@/constants/exercises';

/** Built-in exercises have a detail page; custom ones don't (yet). */
const BUILT_IN_IDS = new Set(EXERCISES.map(e => e.id));
export const hasDetailPage = (exerciseId: string) => BUILT_IN_IDS.has(exerciseId);

export function fmtDuration(sec: number): string {
  if (sec < 60) return `${sec} sec`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** Live clock for a workout in progress: 4:05 or 1:04:05. */
export function fmtClock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function fmtVolume(lbs: number): string {
  if (lbs >= 1000) return `${(lbs / 1000).toFixed(1)}k lbs`;
  return `${Math.round(lbs)} lbs`;
}

export function relativeDate(iso: string): string {
  // Compare local calendar dates, including across short and long DST days.
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const logged = new Date(iso);
  const days = (day(new Date()) - day(logged)) / 86_400_000;
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return `${days} days ago`;
  return logged.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function fullDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** A playful way to picture a session's total volume, or null when it is small. */
export function funComparison(lbs: number): string | null {
  if (lbs >= 300_000) return `${(lbs / 300_000).toFixed(1)} blue whales`;
  if (lbs >= 12_000) return `${(lbs / 12_000).toFixed(1)} elephants`;
  if (lbs >= 3_000) return `${(lbs / 3_000).toFixed(1)} small cars`;
  if (lbs >= 900) return `${(lbs / 900).toFixed(1)} grand pianos`;
  if (lbs >= 150) return `${(lbs / 150).toFixed(1)} refrigerators`;
  return null;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
