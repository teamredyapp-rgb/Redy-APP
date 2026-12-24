/**
 * The Train tab's one primary action, a button floating above the tab bar
 * where the thumb already is: start an empty workout, or resume the one in
 * progress (with its name and running clock, so you know what you are going
 * back to). The whole bar is the button; the lime circle marks it.
 */

import { Icon } from '@/components/ui/Icon';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { PressableScale, Txt } from '@/components/ui';
import { useWorkout, useWorkoutSeconds } from '@/lib/workoutContext';
import { layout, makeStyles, radius, space, useTheme } from '@/theme';
import { fmtClock, plural } from './format';

function Pill({ title, sub, label, hint, onPress }: {
  title: string; sub: ReactNode; label: string; hint?: string; onPress: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <PressableScale onPress={onPress} accessibilityLabel={label} accessibilityHint={hint} style={s.bar}>
      <View style={s.text}>
        <Txt variant="bodyStrong" numberOfLines={1}>{title}</Txt>
        <Txt variant="sub" tone="muted" numberOfLines={1}>{sub}</Txt>
      </View>
      <View style={s.play}><Icon name="play" size={22} color={c.onAccent} /></View>
    </PressableScale>
  );
}

/** Its own component so only this pill re-renders every second. */
function ResumePill({ onResume }: { onResume: () => void }) {
  const { workoutName, exercises } = useWorkout();
  const clock = fmtClock(useWorkoutSeconds());
  return (
    <Pill
      title={workoutName ? `Resume ${workoutName}` : 'Resume workout'}
      sub={<><Txt variant="numSm" tone="accent">{clock}</Txt> · {plural(exercises.length, 'exercise')}</>}
      label={`Resume workout. ${workoutName || 'Workout'} in progress, ${clock} elapsed`}
      onPress={onResume}
    />
  );
}

export function StartBar({ isActive, onStart, onResume }: { isActive: boolean; onStart: () => void; onResume: () => void }) {
  if (isActive) return <ResumePill onResume={onResume} />;
  return (
    <Pill
      title="Start empty workout"
      sub="Add exercises as you go"
      label="Start empty workout"
      hint="Opens a blank workout. Add exercises as you go."
      onPress={onStart}
    />
  );
}

const useStyles = makeStyles(c => ({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, marginHorizontal: layout.dockPad,
    padding: space.sm, paddingLeft: space.lg, borderRadius: radius.buttonLg,
    backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.panelHiBorder,
    boxShadow: '0px 10px 26px rgba(0,0,0,0.7)',
  },
  text: { flex: 1 },
  play: {
    width: layout.buttonMd, height: layout.buttonMd, borderRadius: radius.pill,
    backgroundColor: c.accent, borderWidth: 1, borderColor: c.accentBorder,
    alignItems: 'center', justifyContent: 'center',
  },
}));
