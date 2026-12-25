/**
 * Plays the Wrapped slides as a story. Tap the left 30% to go back and the rest
 * to go forward, press and hold to pause, swipe down to close. A screen reader gets
 * next, previous and pause as actions. Each slide advances by itself after 6.5 s;
 * the current bar fills linearly over that time and freezes while paused.
 *
 * The timer only runs while the screen is focused and the app is in the
 * foreground. With Reduce Motion on there is no timer at all (taps only) and
 * slides swap without fading.
 */

import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptic, makeStyles, spring } from '@/theme';
import { ShareActions, useShareCard } from './ShareCard';
import { buildSlides, FILL, Slide, type Story } from './slides';
import { StoryFrame } from './StoryFrame';

const SLIDE_MS = 6500;
/** Taps left of this share of the screen width go back. */
const BACK_ZONE = 0.3;
const HOLD_MS = 220;
const TAP_SLOP = 12;

const ENTER = FadeIn.springify(spring.smooth.duration).dampingRatio(1);
const EXIT = FadeOut.springify(spring.snappy.duration).dampingRatio(1);

function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', st => setActive(st === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

// ─── Progress bars ─────────────────────────────────────────────────────────────

function CurrentBar({ progress, filled }: { progress: SharedValue<number>; filled: boolean }) {
  const s = useStyles();
  const fill = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));
  return <Animated.View style={[s.barFill, filled && s.barFillDark, fill]} />;
}

function StoryBars({ count, index, progress, filled }: { count: number; index: number; progress: SharedValue<number>; filled: boolean }) {
  const s = useStyles();
  return (
    <View style={s.bars} accessible accessibilityRole="progressbar" accessibilityLabel={`Slide ${index + 1} of ${count}`}>
      {Array.from({ length: count }, (_, k) => (
        <View key={k} style={[s.bar, filled && s.barDark]}>
          {k < index && <View style={[s.barFill, filled && s.barFillDark, s.barFull]} />}
          {k === index && <CurrentBar progress={progress} filled={filled} />}
        </View>
      ))}
    </View>
  );
}

// ─── Player ────────────────────────────────────────────────────────────────────

export function StoryPlayer({ story, label, onClose }: { story: Story; label: string; onClose: () => void }) {
  const s = useStyles();
  const reduceMotion = useReducedMotion();
  const focused = useIsFocused();
  const appActive = useAppActive();
  const { width } = useWindowDimensions();
  const { cardRef, share, sharing } = useShareCard(story.d);

  const slides = useMemo(() => buildSlides(story), [story]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [dragging, setDragging] = useState(false);
  // Under Reduce Motion the bars show position only: the current one is full.
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  const kind = slides[index];
  const filled = !!FILL[kind];
  const last = index === slides.length - 1;
  const running = !reduceMotion && !last && !paused && !held && !dragging && focused && appActive;

  const go = useCallback((dir: 1 | -1) => {
    const next = Math.min(Math.max(index + dir, 0), slides.length - 1);
    if (next === index) return;
    progress.set(reduceMotion || next === slides.length - 1 ? 1 : 0);
    setIndex(next);
    haptic('select');
  }, [index, slides.length, progress, reduceMotion]);

  // The timer is the bar's own animation: when it finishes, move on. Pausing
  // cancels it in place, so resuming only waits for what was left. A new slide
  // always starts from zero (the bar's value may not have reset on the UI
  // thread yet when this runs).
  const timedIndex = useRef(-1);
  useEffect(() => {
    if (!running) return;
    const from = timedIndex.current === index ? progress.get() : 0;
    timedIndex.current = index;
    const remaining = Math.max(0, 1 - from) * SLIDE_MS;
    progress.set(withTiming(1, { duration: remaining, easing: Easing.linear }, (finished) => {
      if (finished) scheduleOnRN(go, 1);
    }));
    return () => cancelAnimation(progress);
  }, [running, index, go, progress]);

  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDistance(TAP_SLOP)
    .onEnd((e, success) => {
      if (success) go(e.absoluteX < width * BACK_ZONE ? -1 : 1);
    });
  const hold = Gesture.LongPress()
    .runOnJS(true)
    .minDuration(HOLD_MS)
    .maxDistance(TAP_SLOP)
    .onStart(() => setHeld(true))
    .onFinalize(() => setHeld(false));
  const tapOrHold = Gesture.Race(hold, tap);

  const canPause = !reduceMotion && !last;

  return (
    <StoryFrame
      label={label}
      onClose={onClose}
      onDragging={setDragging}
      bars={<StoryBars count={slides.length} index={index} progress={progress} filled={filled} />}
      filled={filled}
      footer={last && <ShareActions onShare={share} sharing={sharing} onDone={onClose} />}
    >
      <GestureDetector gesture={tapOrHold}>
        <View
          style={s.stage}
          accessible
          accessibilityRole="adjustable"
          accessibilityHint="Swipe up or down to change slides"
          accessibilityLiveRegion="polite"
          accessibilityActions={[
            { name: 'increment', label: 'Next slide' },
            { name: 'decrement', label: 'Previous slide' },
            ...(canPause ? [{ name: 'pause', label: paused ? 'Play story' : 'Pause story' }] : []),
          ]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'pause') setPaused(p => !p);
            else go(e.nativeEvent.actionName === 'increment' ? 1 : -1);
          }}
        >
          <Animated.View
            key={`${index}-${kind}`}
            entering={reduceMotion ? undefined : ENTER}
            exiting={reduceMotion ? undefined : EXIT}
            style={StyleSheet.absoluteFill}
          >
            <Slide kind={kind} story={story} cardRef={cardRef} />
          </Animated.View>
        </View>
      </GestureDetector>
    </StoryFrame>
  );
}

const useStyles = makeStyles(c => ({
  bars: { flexDirection: 'row', gap: 4, height: 3, marginHorizontal: 16 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: '#3A3A40', overflow: 'hidden' },
  barDark: { backgroundColor: 'rgba(10,10,10,0.25)' },
  barFill: { height: '100%', borderRadius: 2, backgroundColor: c.text },
  barFillDark: { backgroundColor: c.onAccent },
  barFull: { width: '100%' },
  stage: { flex: 1 },
}));
