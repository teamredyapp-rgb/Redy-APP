/**
 * suggestWorkout.ts — picks today's suggested Free Kit from real history:
 * the kit you've gone longest without (never-done kits first, in kit order).
 */

import type { WorkoutLog } from './database';
import { QUICK_START_TEMPLATES, type QuickStartTemplate } from './quickStartTemplates';
import { dayKey } from './progressData';

export interface WorkoutSuggestion {
  kit:          QuickStartTemplate;
  /** Days since this kit was last done; null = never. */
  lastDoneDays: number | null;
  trainedToday: boolean;
}

export function suggestKit(workouts: WorkoutLog[], now = new Date()): WorkoutSuggestion {
  const lastDone = new Map<string, number>();
  for (const w of workouts) {
    if (!w.logged_at) continue;
    const t = new Date(w.logged_at).getTime();
    const key = w.workout_name.toLowerCase();
    if (t > (lastDone.get(key) ?? 0)) lastDone.set(key, t);
  }

  const ranked = [...QUICK_START_TEMPLATES].sort((a, b) =>
    (lastDone.get(a.name.toLowerCase()) ?? 0) - (lastDone.get(b.name.toLowerCase()) ?? 0));
  const kit = ranked[0];
  const last = lastDone.get(kit.name.toLowerCase());

  const todayKey = dayKey(now);
  return {
    kit,
    lastDoneDays: last ? Math.floor((now.getTime() - last) / 86_400_000) : null,
    trainedToday: workouts.some(w => w.logged_at && dayKey(w.logged_at) === todayKey),
  };
}
