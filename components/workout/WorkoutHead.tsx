/**
 * The top of the logger: the way out with the workout's name, the rest you are in,
 * Finish, and under it how far along you are. The bar opens the list of every lift.
 */

import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { fmtClock, plural } from '@/components/train/format';
import { Icon, PressableScale, Txt } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { useWorkoutSeconds } from '@/lib/workoutContext';
import { makeStyles, minHit, useTheme } from '@/theme';
import { fmtRestWords, minutesLeft } from './format';
import { listEnter, listExit } from './layout';
import { useRest } from './useRest';

const RING = 22;
const R = 9;
const ROUND = 2 * Math.PI * R;
const RING_OFF = '#3A3A40';

function RestClock({ onPress }: { onPress: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  const rest = useRest();
  if (!rest) return null;
  return (
    <Animated.View entering={listEnter} exiting={listExit}>
      <PressableScale
        onPress={onPress}
        haptic="select"
        accessibilityLabel={`Rest, ${fmtRestWords(rest.left)} left`}
        accessibilityHint="Opens the rest timer"
        style={s.rest}
      >
        <Svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`}>
          <Circle cx={11} cy={11} r={R} stroke={RING_OFF} strokeWidth={3} fill="none" />
          <Circle
            cx={11} cy={11} r={R} stroke={c.violet} strokeWidth={3} strokeLinecap="round" fill="none"
            strokeDasharray={`${ROUND} ${ROUND}`} strokeDashoffset={ROUND * (1 - rest.left / rest.total)}
            transform="rotate(-90 11 11)"
          />
        </Svg>
        <Txt variant="numSm" tone="muted" maxFontSizeMultiplier={1.2}>Rest</Txt>
        <Big size={26} style={{ fontVariant: ['tabular-nums'] }}>{fmtClock(rest.left)}</Big>
      </PressableScale>
    </Animated.View>
  );
}

export function WorkoutHead({ title, onBack, backLabel = 'Leave workout', onRest, action, onAction, actionLabel }: {
  title: string;
  onBack: () => void;
  backLabel?: string;
  /** Missing where the rest has its own place on the screen. */
  onRest?: () => void;
  action: string;
  onAction: () => void;
  actionLabel: string;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.head}>
      <PressableScale onPress={onBack} accessibilityLabel={backLabel} style={s.back}>
        <Icon name="chevron-back" size={22} color={c.text} />
        <Txt variant="bodyStrong" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ flexShrink: 1 }}>{title}</Txt>
      </PressableScale>
      {onRest && <RestClock onPress={onRest} />}
      <PressableScale onPress={onAction} haptic="select" accessibilityLabel={actionLabel} style={s.action}>
        <Txt variant="subStrong" maxFontSizeMultiplier={1.3}>{action}</Txt>
      </PressableScale>
    </View>
  );
}

function TimeLeft({ done, total }: { done: number; total: number }) {
  const seconds = useWorkoutSeconds();
  const left = `about ${minutesLeft(total - done, done, seconds)} min`;
  const text = done === 0 && seconds < 90 ? `Just started, ${left}` : done === total ? `${fmtClock(seconds)} in` : `${fmtClock(seconds)} in, ${left} to go`;
  return <Txt variant="numSm" tone="muted" maxFontSizeMultiplier={1.3}>{text}</Txt>;
}

/** One small bar a set: done, up now, to do. */
export function SetBars({ done, total, height = 6, gap = 3, showNow }: { done: number; total: number; height?: number; gap?: number; showNow?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: total > 30 ? 2 : gap }}>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1, height, borderRadius: height > 8 ? 3 : 2,
            backgroundColor: i < done || (showNow && i === done) ? c.meterOn : c.meterOff,
            opacity: showNow && i === done ? 0.4 : 1,
          }}
        />
      ))}
    </View>
  );
}

export function WorkoutProgress({ done, total, lifts, onPress }: {
  done: number; total: number; lifts: number;
  /** Missing on the list itself. */
  onPress?: () => void;
}) {
  const s = useStyles();
  const at = Math.min(done + 1, total);
  const body = (
    <>
      <View style={s.progressRow}>
        <Txt variant="subStrong" maxFontSizeMultiplier={1.3}>{done === total ? (total === 1 ? 'Your set is done' : `All ${total} sets done`) : `Set ${at} of ${total}`}</Txt>
        <TimeLeft done={done} total={total} />
      </View>
      <SetBars done={done} total={total} showNow />
    </>
  );
  if (!onPress) return <View style={s.progress}>{body}</View>;
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityLabel={`${plural(done, 'set')} of ${total} done. All ${plural(lifts, 'lift')}`}
      accessibilityHint="Opens the list of lifts"
      style={s.progress}
    >
      {body}
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingLeft: 8, paddingRight: 14, paddingBottom: 6 },
  back: { minHeight: minHit, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6 },
  rest: { minHeight: minHit, flexDirection: 'row', alignItems: 'center', gap: 8 },
  action: {
    minHeight: minHit, justifyContent: 'center', paddingHorizontal: 16, borderRadius: minHit / 2, borderWidth: 1.5, borderColor: c.border,
    // Over a picture on the rest page
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  progress: { paddingHorizontal: 18, paddingBottom: 12, gap: 6 },
  progressRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 10 },
}));
