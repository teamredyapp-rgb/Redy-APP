/**
 * Workouts you can start: your own saved ones and the starter kits, in one shape,
 * with what your history says about them (when you last did them, how long they
 * take, the numbers to beat) and which one is up next.
 */

import type { LogExerciseDetail, WorkoutLog, WorkoutTemplateWithExercises } from './database';
import { workoutLook, type WorkoutLook } from './muscles';
import { QUICK_START_TEMPLATES, type QuickStartTemplate } from './quickStartTemplates';

export interface LastTime { sets: number; weight: string; reps: string }
export interface PlanLift {
  key: string;
  exId: string;
  name: string;
  muscle: string;
  /** Working sets the last time you did this lift, with your best one. Missing when you never have. */
  last?: LastTime;
  /** Sets a starter kit asks for. */
  sets?: number;
}

export interface Plan {
  id: string;
  name: string;
  lifts: PlanLift[];
  look: WorkoutLook;
  minutes: number;
  /** When you last did it, or null for never. */
  lastDone: string | null;
  source: { kind: 'mine'; template: WorkoutTemplateWithExercises } | { kind: 'kit'; kit: QuickStartTemplate };
}

export interface Plans { mine: Plan[]; kits: Plan[]; next: Plan }

/** A session shorter than this says nothing about how long the workout takes. */
const REAL_SESSION_MIN = 10;

const key = (name: string) => name.trim().toLowerCase();
const newer = (a: string | null | undefined, b: string | null | undefined) => ((a ?? '') > (b ?? '') ? a : b) ?? null;

/** Best working set of each lift, from the last session it was in. `workouts` is oldest first. */
function lastTimes(workouts: readonly WorkoutLog[]): Map<string, LastTime> {
  const map = new Map<string, LastTime>();
  for (const w of workouts) {
    for (const ex of (w.sets_detail ?? []) as LogExerciseDetail[]) {
      const working = ex.sets.filter(s => s.type !== 'W' && parseInt(s.reps, 10) > 0);
      if (working.length === 0) continue;
      const load = (s: { weight: string; reps: string }) => (parseFloat(s.weight) || 0) * 1000 + (parseInt(s.reps, 10) || 0);
      const best = working.reduce((a, b) => (load(b) > load(a) ? b : a));
      map.set(key(ex.name), { sets: working.length, weight: best.weight || '0', reps: best.reps });
    }
  }
  return map;
}

export function buildPlans(templates: readonly WorkoutTemplateWithExercises[], workouts: readonly WorkoutLog[]): Plans {
  const lifted = lastTimes(workouts);
  const sessions = new Map<string, { at: string; minutes: number | null }>();
  for (const w of workouts) {
    if (!w.logged_at) continue;
    const minutes = Math.round((w.duration ?? 0) / 60);
    const before = sessions.get(key(w.workout_name));
    sessions.set(key(w.workout_name), { at: w.logged_at, minutes: minutes >= REAL_SESSION_MIN ? minutes : before?.minutes ?? null });
  }

  const mine = templates.map((template): Plan => {
    const done = sessions.get(key(template.name));
    return {
      id: template.id,
      name: template.name,
      lifts: template.exercises.map((ex, i) => ({
        key: `${ex.exercise_id}-${i}`, exId: ex.exercise_id, name: ex.name, muscle: ex.muscle,
        last: lifted.get(key(ex.name))
          ?? (ex.prev_weight ? { sets: 0, weight: String(ex.prev_weight), reps: String(ex.prev_reps ?? 0) } : undefined),
      })),
      look: workoutLook(template.name, template.exercises),
      minutes: done?.minutes ?? Math.max(20, template.exercises.length * 8),
      lastDone: newer(done?.at, template.last_performed),
      source: { kind: 'mine', template },
    };
  });

  const kits = QUICK_START_TEMPLATES.map((kit): Plan => ({
    id: kit.id,
    name: kit.name,
    lifts: kit.exercises.map((ex, i) => ({
      key: `${ex.exId}-${i}`, exId: ex.exId, name: ex.name, muscle: ex.muscle, sets: ex.sets, last: lifted.get(key(ex.name)),
    })),
    look: workoutLook(kit.name, kit.exercises),
    minutes: parseInt(kit.duration.replace(/\D/g, ''), 10) || kit.exercises.length * 8,
    lastDone: sessions.get(key(kit.name))?.at ?? null,
    source: { kind: 'kit', kit },
  }));

  // Up next is the one you have gone longest without: one of yours, or a kit until you have your own.
  // A workout you saved but haven't started yet counts from the day you saved it.
  const since = (p: Plan) => Date.parse(p.lastDone ?? (p.source.kind === 'mine' ? p.source.template.created_at : null) ?? '') || 0;
  const pool = mine.length > 0 ? mine : kits;
  const next = pool.reduce((a, b) => (since(b) < since(a) ? b : a));
  return { mine, kits, next };
}

/** The lift to beat on a workout's card: its first one with numbers behind it. */
export function toBeat(plan: Plan): { name: string; last: LastTime } | null {
  const lift = plan.lifts.find(l => l.last && parseFloat(l.last.weight) > 0);
  return lift?.last ? { name: shortLift(lift.name), last: lift.last } : null;
}

/** "Incline Dumbbell Press" becomes "Incline Press": short enough to share a line with its numbers. */
function shortLift(name: string): string {
  const plain = name
    .replace(/\(.*?\)/g, '')
    .replace(/\b(barbell|dumbbell|cable|machine|smith|seated|standing|flat|conventional|supported)\b/gi, '')
    .replace(/\s+/g, ' ').trim();
  return /^bench press$/i.test(plain) ? 'Bench' : plain || name;
}

/** One word for a workout's pill: "Push Day" is "Push", "Leg Day" is "Legs", "Upper Pump" is "Upper". */
export function pillName(name: string): string {
  const [first, second, ...rest] = name.trim().split(/\s+/);
  if (!second || rest.length > 0 || !/^(day|workout|session|pump|training)$/i.test(second)) return name.trim();
  return /^(leg|arm|shoulder|glute|ab)$/i.test(first) ? `${first}s` : first;
}
