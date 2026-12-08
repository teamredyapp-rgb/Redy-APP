/**
 * The Train tab's one primary action, on a glass tray floating above the tab
 * bar where the thumb already is: start an empty workout, or resume the one in progress (with its
 * name and running clock, so you know what you are going back to).
 */

import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Txt } from '@/components/ui';
import { GlassFill } from '@/components/ui/Glass';
import { useWorkout, useWorkoutSeconds } from '@/lib/workoutContext';
import { layout, makeStyles, radius, space, useTheme } from '@/theme';
import { ActionButton } from './ActionButton';
import { fmtClock } from './format';

/** The glass tray is the button's corner radius plus its own padding, so the curves stay parallel. */
const TRAY_RADIUS = radius.md + space.sm;

/** Its own component so only this line re-renders every second. */
function InProgressLine() {
  const { c } = useTheme();
  const s = useStyles();
  const { workoutName, exercises } = useWorkout();
  const seconds = useWorkoutSeconds();
  const name = workoutName || 'Workout';
  return (
    <Animated.View entering={FadeIn} style={s.line} accessible accessibilityLabel={`${name} in progress, ${fmtClock(seconds)} elapsed`}>
      <Ionicons name="barbell-outline" size={18} color={c.accentFg} />
      <Txt variant="sub" numberOfLines={1} style={s.flex}>
        {name}<Txt variant="sub" tone="muted"> · {exercises.length} {exercises.length === 1 ? 'exercise' : 'exercises'}</Txt>
      </Txt>
      <Txt variant="numSm" tone="accent">{fmtClock(seconds)}</Txt>
    </Animated.View>
  );
}

export function StartBar({ isActive, onStart, onResume }: { isActive: boolean; onStart: () => void; onResume: () => void }) {
  const s = useStyles();
  return (
    <View style={s.bar}>
      <GlassFill radius={TRAY_RADIUS} />
      {isActive && <InProgressLine />}
      {isActive
        ? <ActionButton label="Resume workout" icon="play" onPress={onResume} />
        : <ActionButton
            label="Start empty workout"
            icon="add"
            onPress={onStart}
            accessibilityHint="Opens a blank workout. Add exercises as you go."
          />}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  bar: {
    marginHorizontal: layout.screenPad, padding: space.sm, gap: space.sm, borderRadius: TRAY_RADIUS,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm, paddingTop: space.xs },
}));
