import { useWorkout, useWorkoutSeconds } from '@/lib/workoutContext';

/** Seconds left of the rest you are in, and how long it is in all. Null when you are not resting. */
export function useRest(): { left: number; total: number } | null {
  const { rest, startedAt } = useWorkout();
  const seconds = useWorkoutSeconds();
  if (!rest || startedAt === null || rest.seconds <= 0) return null;
  // Both clocks count from the start of the workout, so this stays pure and exact
  const gone = Math.max(0, seconds - Math.floor((rest.from - startedAt) / 1000));
  return { left: Math.max(0, rest.seconds - gone), total: rest.seconds };
}
