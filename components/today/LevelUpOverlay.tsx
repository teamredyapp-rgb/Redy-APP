/**
 * Level-up moment: the one place on Today that gets a bouncy animation.
 * Shows for about 2.6 s and never blocks touches.
 */

import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Txt } from '@/components/ui';
import { VoltOrb } from '@/components/VoltOrb';
import { radius, space, spring, useTheme } from '@/theme';

export interface LevelUpInfo { level: number; rank: string }

export function LevelUpOverlay({ info, onDismiss }: { info: LevelUpInfo | null; onDismiss: () => void }) {
  const { c } = useTheme();
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.8);

  useEffect(() => {
    if (!info) return;
    opacity.set(0);
    scale.set(0.8);
    opacity.set(withTiming(1, { duration: 240 }));
    scale.set(withSpring(1, spring.hero));
    const fade = setTimeout(() => opacity.set(withTiming(0, { duration: 400 })), 2600);
    const done = setTimeout(onDismiss, 3050);
    return () => { clearTimeout(fade); clearTimeout(done); };
  }, [info, onDismiss, opacity, scale]);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const boxStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  if (!info) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="assertive"
      style={[StyleSheet.absoluteFill, styles.scrim, { backgroundColor: c.scrim }, scrimStyle]}
    >
      <Animated.View style={[styles.box, { backgroundColor: c.panel, borderColor: c.border }, boxStyle]}>
        <VoltOrb size={150} progress={1} accessibilityLabel="Level complete" />
        <Txt variant="label" tone="accent" style={{ marginTop: space.lg }}>Level up</Txt>
        <Txt variant="numXl">Level {info.level}</Txt>
        <Txt variant="heading" tone="muted">{info.rank}</Txt>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scrim: { alignItems: 'center', justifyContent: 'center', zIndex: 999 },
  box: {
    alignItems: 'center',
    borderRadius: radius.lg + 6,
    borderWidth: 1,
    paddingVertical: space.xxl,
    paddingHorizontal: space.xxxl,
  },
});
