/**
 * Steps in the score breakdown. Motion access is asked for only when the person
 * taps "Turn on" here (or has already allowed it), never when the app opens.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pedometer } from 'expo-sensors';
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { Button } from '@/components/ui';
import { Big, Row, RowIcon, statusColor } from '@/components/ui/figures';
import { STEPS_GOAL, useStepsToday } from '@/lib/useSteps';
import { useTheme } from '@/theme';

const STEPS_ON_KEY = 'redy_steps_enabled';

/** Mounted only once tracking is on, because the hook asks for motion access. */
function LiveSteps() {
  const { c } = useTheme();
  const { steps, available } = useStepsToday();

  if (!available) {
    return (
      <Row
        lead={<RowIcon name="walk-outline" color={c.textMuted} />}
        title="Steps"
        sub="Redy can't read your steps. Check motion access."
        right={Platform.OS !== 'web' && (
          <Button label="Settings" variant="secondary" size="md" onPress={() => { void Linking.openSettings(); }} />
        )}
      />
    );
  }
  if (steps === null) return <Row lead={<RowIcon name="walk-outline" color={c.textMuted} />} title="Steps" sub="Reading today's steps" />;

  const left = STEPS_GOAL - steps;
  const tone = statusColor(c, steps / STEPS_GOAL);
  return (
    <Row
      lead={<RowIcon name="walk-outline" color={tone} />}
      title="Steps"
      sub={left <= 0 ? 'Daily goal reached' : `${left.toLocaleString()} to go of ${STEPS_GOAL.toLocaleString()}`}
      right={<Big size={26} color={tone}>{steps.toLocaleString()}</Big>}
    />
  );
}

export function StepsRow() {
  const { c } = useTheme();
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [flag, perm] = await Promise.all([
          AsyncStorage.getItem(STEPS_ON_KEY),
          Pedometer.getPermissionsAsync().catch(() => null),
        ]);
        // People who allowed motion access before this change keep their steps without tapping again
        if (!cancelled) setEnabled(flag === 'true' || !!perm?.granted);
      } catch {
        if (!cancelled) setEnabled(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (enabled) return <LiveSteps />;

  return (
    <Row
      lead={<RowIcon name="walk-outline" color={c.textMuted} />}
      title="Steps"
      sub="Let Redy count your steps"
      right={enabled === false && (
        <Button
          label="Turn on"
          variant="violet"
          size="md"
          accessibilityLabel="Turn on step tracking"
          onPress={() => {
            AsyncStorage.setItem(STEPS_ON_KEY, 'true').catch(() => {});
            setEnabled(true);
          }}
        />
      )}
    />
  );
}
