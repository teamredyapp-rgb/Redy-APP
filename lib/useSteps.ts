import { Pedometer } from 'expo-sensors';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

export const STEPS_GOAL = 10_000;

/**
 * Today's step count from the phone's motion sensor (the same count the
 * iPhone Health app uses). `steps` is null when unavailable or not permitted.
 * Refreshes whenever the calling screen comes into view.
 */
export function useStepsToday(): { steps: number | null; available: boolean } {
  const [steps,     setSteps]     = useState<number | null>(null);
  const [available, setAvailable] = useState(true);

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!(await Pedometer.isAvailableAsync())) { if (!cancelled) setAvailable(false); return; }
        const perm = await Pedometer.requestPermissionsAsync();
        if (!perm.granted) { if (!cancelled) setAvailable(false); return; }
        const start = new Date(); start.setHours(0, 0, 0, 0);
        const { steps: count } = await Pedometer.getStepCountAsync(start, new Date());
        if (!cancelled) { setSteps(count); setAvailable(true); }
      } catch {
        if (!cancelled) setAvailable(false);
      }
    })();
    return () => { cancelled = true; };
  }, []));

  return { steps, available };
}
