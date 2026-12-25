/**
 * One place that starts workouts, so every entry point (Today, Train, the log
 * menu) behaves the same: ask before replacing a workout in progress, fill in
 * last session's sets and numbers as hints, then open the logger.
 */

import { router } from 'expo-router';
import { useCallback } from 'react';

import { useAuth } from '@/lib/authContext';
import {
  fetchLastWorkoutLogByName,
  type LogExerciseDetail,
  type WorkoutTemplateWithExercises,
} from '@/lib/database';
import { pastOf, setsLikeLastTime, useLiftHistory } from '@/lib/liftHistory';
import type { QuickStartTemplate } from '@/lib/quickStartTemplates';
import { useWorkout } from '@/lib/workoutContext';
import { haptic } from '@/theme';

type Ghost = { weight: string; reps: string; unilateral?: boolean };

/** Best set per exercise from the last time this workout was logged. */
async function lastSessionNumbers(userId: string, workoutName: string): Promise<Record<string, Ghost>> {
  const ghosts: Record<string, Ghost> = {};
  if (!userId) return ghosts;
  try {
    const prev = await fetchLastWorkoutLogByName(userId, workoutName);
    for (const ex of (prev?.sets_detail ?? []) as LogExerciseDetail[]) {
      const best = (ex.sets as { weight: string; reps: string }[]).reduce<Ghost | null>(
        (b, s) => (!s.weight ? b : !b ? s : parseFloat(s.weight) >= parseFloat(b.weight) ? s : b),
        null,
      );
      if (best) ghosts[ex.name.toLowerCase()] = { ...best, unilateral: ex.unilateral };
    }
  } catch { /* hints are optional */ }
  return ghosts;
}

/**
 * @param beforeLeave runs right before leaving the current screen (close the sheet that started it).
 */
export function useWorkoutLauncher(beforeLeave?: () => void) {
  const { userId } = useAuth();
  const { isActive, startWorkout, loadTemplate, confirmStartNew } = useWorkout();
  const uid = userId ?? '';
  const history = useLiftHistory();

  const open = useCallback(() => { beforeLeave?.(); router.push('/workout'); }, [beforeLeave]);

  const startBlank = useCallback(() => {
    haptic('medium');
    confirmStartNew(() => { startWorkout(); open(); }, beforeLeave);
  }, [confirmStartNew, startWorkout, open, beforeLeave]);

  const resume = useCallback(() => { haptic('light'); open(); }, [open]);

  const startKit = useCallback((kit: QuickStartTemplate) => {
    haptic('medium');
    confirmStartNew(() => {
      void (async () => {
        const ghosts = await lastSessionNumbers(uid, kit.name);
        loadTemplate(
          kit.exercises.map(ex => {
            const g = ghosts[ex.name.toLowerCase()];
            return {
              exId: ex.exId, name: ex.name, muscle: ex.muscle,
              prevWeight: g?.weight ?? '', prevReps: g?.reps ?? '', setCount: ex.sets,
              unilateral: g?.unilateral,
            };
          }),
          kit.name, null,
        );
        open();
      })();
    }, beforeLeave);
  }, [confirmStartNew, loadTemplate, open, beforeLeave, uid]);

  const startTemplate = useCallback((tpl: WorkoutTemplateWithExercises) => {
    haptic('medium');
    confirmStartNew(() => {
      loadTemplate(
        tpl.exercises.map(ex => ({
          exId: ex.exercise_id, name: ex.name, muscle: ex.muscle,
          prevWeight: String(ex.prev_weight ?? ''), prevReps: String(ex.prev_reps ?? ''),
          unilateral: ex.unilateral,
          ...setsLikeLastTime(pastOf(history, ex.name)),
        })),
        tpl.name, tpl.id,
      );
      open();
    }, beforeLeave);
  }, [confirmStartNew, loadTemplate, open, beforeLeave, history]);

  return { isActive, startBlank, resume, startKit, startTemplate };
}
