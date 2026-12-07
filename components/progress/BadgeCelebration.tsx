/**
 * The badge-unlocked moment: the orb fills to full and the badge name pops in
 * on the hero spring (the one bouncy animation in the app). Closes itself after
 * 2.8 s or on any tap. No particles. Under Reduce Motion everything is still
 * and simply appears.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

import { VoltOrb } from '@/components/VoltOrb';
import { Txt } from '@/components/ui';
import type { BadgeState } from '@/lib/achievements';
import { haptic, layout, makeStyles, space, spring } from '@/theme';

const SHOW_MS = 2800;
const CLOSE_MS = 320;

export function BadgeCelebration({ badge, onDone }: { badge: BadgeState; onDone: () => void }) {
  const s = useStyles();
  const reduceMotion = useReducedMotion();
  const scrim = useSharedValue(0);
  const pop = useSharedValue(0);
  const [fill, setFill] = useState(0);
  const closing = useRef(false);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    scrim.set(withSpring(0, spring.smooth));
    pop.set(withSpring(0, spring.smooth));
    setTimeout(onDone, CLOSE_MS);
  }, [onDone, pop, scrim]);

  useEffect(() => {
    haptic('success');
    scrim.set(withSpring(1, spring.smooth));
    pop.set(withSpring(1, spring.hero));
    const f = setTimeout(() => setFill(1), 180);
    const t = setTimeout(close, SHOW_MS);
    return () => { clearTimeout(f); clearTimeout(t); };
  }, [close, pop, scrim]);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: 0.96 * scrim.get() }));
  const popStyle = useAnimatedStyle(() => ({
    opacity: Math.min(pop.get(), 1),
    transform: [{ scale: 0.82 + 0.18 * pop.get() }],
  }));

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <Animated.View style={[StyleSheet.absoluteFill, s.scrim, scrimStyle]} />
      <Pressable style={s.fill} onPress={close} accessibilityRole="button" accessibilityLabel={`Badge earned: ${badge.name}. Close`}>
        <Animated.View style={[s.center, popStyle]}>
          <VoltOrb size={200} progress={reduceMotion ? 1 : fill} active accessibilityLabel="Badge earned" />
          <View style={s.text}>
            <Txt variant="label" tone="accent">Badge earned</Txt>
            <Txt variant="title" style={s.centerText}>{badge.name}</Txt>
            <Txt variant="label" tone="muted">{badge.tier} · {badge.category}</Txt>
            <Txt variant="sub" tone="muted" style={[s.centerText, s.desc]}>{badge.description.split('.')[0]}.</Txt>
          </View>
          <Txt variant="caption" tone="muted" style={s.hint}>Tap anywhere to close</Txt>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const useStyles = makeStyles(c => ({
  scrim: { backgroundColor: c.bg, opacity: 0 },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: layout.screenPad },
  center: { alignItems: 'center' },
  text: { alignItems: 'center', gap: space.xs, marginTop: space.lg },
  centerText: { textAlign: 'center' },
  desc: { marginTop: space.sm, maxWidth: 320 },
  hint: { marginTop: space.xxl },
}));
