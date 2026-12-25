/**
 * The Train tab's one fixed button, just above the tab bar where the thumb
 * already is: start an empty workout, or go back to the one in progress (with
 * its name and running clock). The whole bar is the button.
 */

import { Text, View } from 'react-native';

import { Button, PressableScale, Txt } from '@/components/ui';
import { useWorkout, useWorkoutSeconds } from '@/lib/workoutContext';
import { font, makeStyles, radius, space } from '@/theme';
import { fmtClock, plural } from './format';

/** The workout in progress, with its running clock. Its own component so only this re-renders every second. */
function Resume({ onPress }: { onPress: () => void }) {
  const s = useStyles();
  const { workoutName, exercises } = useWorkout();
  const clock = fmtClock(useWorkoutSeconds());
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={`Resume workout. ${workoutName || 'Workout'} in progress, ${clock} elapsed`}
      style={s.bar}
    >
      <View style={s.text}>
        <Txt variant="heading" numberOfLines={1}>{workoutName || 'Your workout'}</Txt>
        <Txt variant="sub" tone="muted" numberOfLines={1} style={{ marginTop: 4 }}>
          <Txt variant="numSm" tone="accent">{clock}</Txt> in, {plural(exercises.length, 'lift')}
        </Txt>
      </View>
      <View style={s.resume}><Text maxFontSizeMultiplier={1.3} style={s.resumeText}>Resume</Text></View>
    </PressableScale>
  );
}

export function StartBar({ isActive, onStart, onResume }: { isActive: boolean; onStart: () => void; onResume: () => void }) {
  if (isActive) return <Resume onPress={onResume} />;
  return <Button label="Start empty workout" icon="add" variant="secondary" haptic={null} onPress={onStart} />;
}

const useStyles = makeStyles(c => ({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, padding: 10, paddingLeft: space.lg, borderRadius: radius.buttonLg,
    backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.panelHiBorder,
  },
  text: { flex: 1 },
  resume: { minHeight: 44, borderRadius: 22, paddingHorizontal: 18, justifyContent: 'center', backgroundColor: c.accent },
  resumeText: { fontFamily: font.bold, fontSize: 16, lineHeight: 20, color: c.onAccent },
}));
