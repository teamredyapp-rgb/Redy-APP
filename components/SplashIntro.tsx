/**
 * Launch intro: the Redy name on the themed background for about 0.65 s
 * (a short hold, then a quick fade), covering the app while routing waits.
 *
 * `onDone` is called exactly once, from a timer, so the intro can never get
 * stuck on an animation callback. Under Reduce Motion there is no fade: the
 * name shows, then is removed.
 */

import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

import { Big } from '@/components/ui/figures';
import { spring, useTheme } from '@/theme';

const HOLD_MS = 420;
/** Hold plus the snappy fade (about 240 ms). */
const DONE_MS = HOLD_MS + spring.snappy.duration;

export function SplashIntro({ onDone }: { onDone: () => void }) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  const called = useRef(false);
  const latestOnDone = useRef(onDone);

  useEffect(() => { latestOnDone.current = onDone; }, [onDone]);

  useEffect(() => {
    const fade = reduceMotion ? null : setTimeout(() => opacity.set(withSpring(0, spring.snappy)), HOLD_MS);
    const done = setTimeout(() => {
      if (called.current) return;
      called.current = true;
      latestOnDone.current();
    }, DONE_MS);
    return () => {
      if (fade) clearTimeout(fade);
      clearTimeout(done);
    };
  }, [opacity, reduceMotion]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View style={[styles.root, { backgroundColor: c.bg }, fadeStyle]} pointerEvents="none">
      <View style={styles.center}>
        <Big size={120} black line={0.8} maxFontSizeMultiplier={1} accessibilityRole="header">Redy</Big>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 999 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
