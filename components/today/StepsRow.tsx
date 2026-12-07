/**
 * Steps in the score breakdown. Motion access is asked for only when the person
 * taps "Turn on" here (or has already allowed it), never when the app opens.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Pedometer } from 'expo-sensors';
import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { Button, Meter, Txt } from '@/components/ui';
import { STEPS_GOAL, useStepsToday } from '@/lib/useSteps';
import { space, useTheme } from '@/theme';

const STEPS_ON_KEY = 'redy_steps_enabled';

function StepsShell({ value, note, children }: { value: string; note: string; children?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ paddingVertical: space.md, gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Ionicons name="walk-outline" size={22} color={c.accentFg} style={{ width: 24 }} />
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong">Steps</Txt>
          <Txt variant="caption" tone="muted">{note}</Txt>
        </View>
        <Txt variant="num">{value}</Txt>
      </View>
      {children}
    </View>
  );
}

/** Mounted only once tracking is on, because the hook asks for motion access. */
function LiveSteps() {
  const { steps, available } = useStepsToday();

  if (!available) {
    return (
      <StepsShell value="—" note="Steps aren't available. Check motion access for Redy.">
        {Platform.OS !== 'web' && (
          <Button label="Open settings" variant="secondary" size="md" onPress={() => { void Linking.openSettings(); }} />
        )}
      </StepsShell>
    );
  }
  if (steps === null) return <StepsShell value="—" note="Reading today's steps…" />;

  const left = STEPS_GOAL - steps;
  return (
    <StepsShell
      value={steps.toLocaleString()}
      note={left <= 0 ? 'Daily step goal reached' : `${left.toLocaleString()} to go of ${STEPS_GOAL.toLocaleString()}`}
    >
      <View style={{ marginLeft: 24 + space.md }}>
        <Meter value={steps / STEPS_GOAL} label="Steps toward daily goal" />
      </View>
    </StepsShell>
  );
}

export function StepsRow() {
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

  if (enabled === null) return <StepsShell value="—" note="Checking step tracking…" />;
  if (enabled) return <LiveSteps />;

  return (
    <StepsShell value="—" note="Count today's steps from your phone's motion sensor.">
      <Button
        label="Turn on step tracking"
        variant="secondary"
        size="md"
        icon="walk-outline"
        onPress={() => {
          AsyncStorage.setItem(STEPS_ON_KEY, 'true').catch(() => {});
          setEnabled(true);
        }}
      />
    </StepsShell>
  );
}
