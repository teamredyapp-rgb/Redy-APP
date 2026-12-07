/**
 * The personal-record moment: slides in on the hero spring (the one earned,
 * bouncier motion in the logger), stays about 3 s, then fades away.
 */

import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { FadeOut, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Txt } from '@/components/ui';
import { makeStyles, radius, space, spring, useTheme } from '@/theme';

const VISIBLE_MS = 3200;

export function PRToast({ name, diff, onDone }: { name: string; diff: string; onDone: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  const shown = useSharedValue(0);

  useEffect(() => {
    shown.set(withSpring(1, spring.hero));
    const t = setTimeout(onDone, VISIBLE_MS);
    return () => clearTimeout(t);
  }, [shown, onDone]);

  const anim = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.get()),
    transform: [{ translateY: (1 - shown.get()) * -24 }, { scale: 0.94 + 0.06 * shown.get() }],
  }));

  return (
    <Animated.View
      exiting={FadeOut.duration(220)}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[s.toast, anim]}
    >
      <View style={s.icon}>
        <Ionicons name="trophy-outline" size={24} color={c.onAccent} />
      </View>
      <View style={s.text}>
        <Txt variant="label" tone="accent">New personal record</Txt>
        <Txt variant="bodyStrong" numberOfLines={1}>{name}</Txt>
        <Txt variant="sub" tone="muted">{diff} lbs over your best</Txt>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles(c => ({
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    padding: space.md, borderRadius: radius.md, borderWidth: 1,
    backgroundColor: c.panelHi, borderColor: c.accentBorder,
  },
  icon: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: c.accent,
    alignItems: 'center', justifyContent: 'center',
  },
  text: { flex: 1 },
}));
