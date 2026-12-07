/**
 * EdgeGlow — a living light that traces the edge of the screen during a
 * Link Up, in the group's colour (blue for a duo, green for a squad).
 *
 * Two comets of light chase each other around the rounded frame on top of a
 * softly breathing outline; a partner PR or hype makes the whole frame flare.
 * Purely decorative: never takes touches.
 */

import { useEffect } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing, useAnimatedProps, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

// Matches the corner radius of modern iPhones' screens
const CORNER = Platform.OS === 'ios' ? 54 : 28;
const INSET = 2;

export function EdgeGlow({ colors, flareKey = 0 }: {
  /** 3–4 shades of the group colour, dark → light. */
  colors: readonly string[];
  /** Change this number to make the frame flare (e.g. on a partner PR). */
  flareKey?: number;
}) {
  const { width, height } = useWindowDimensions();
  const w = width - INSET * 2, h = height - INSET * 2;
  const r = Math.min(CORNER, w / 2, h / 2);
  const perimeter = 2 * (w - 2 * r) + 2 * (h - 2 * r) + 2 * Math.PI * r;

  const chaseA  = useSharedValue(0);
  const chaseB  = useSharedValue(0);
  const breathe = useSharedValue(0);
  const flare   = useSharedValue(0);

  useEffect(() => {
    chaseA.value  = withRepeat(withTiming(1, { duration: 5200, easing: Easing.linear }), -1, false);
    chaseB.value  = withRepeat(withTiming(1, { duration: 8300, easing: Easing.linear }), -1, false);
    breathe.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [chaseA, chaseB, breathe]);

  useEffect(() => {
    if (!flareKey) return;
    flare.value = withSequence(
      withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 1400, easing: Easing.in(Easing.quad) }),
    );
  }, [flareKey, flare]);

  const outline = useAnimatedProps(() => ({ opacity: 0.28 + 0.22 * breathe.value + 0.5 * flare.value }));
  const halo    = useAnimatedProps(() => ({ opacity: 0.10 + 0.08 * breathe.value + 0.35 * flare.value }));

  const rect = { x: INSET, y: INSET, width: w, height: h, rx: r, ry: r, fill: 'none' } as const;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="edgeGrad" x1="0" y1="0" x2="1" y2="1">
            {colors.map((c, i) => (
              <Stop key={i} offset={i / Math.max(colors.length - 1, 1)} stopColor={c} />
            ))}
          </LinearGradient>
          <LinearGradient id="edgeGradRev" x1="1" y1="0" x2="0" y2="1">
            {[...colors].reverse().map((c, i) => (
              <Stop key={i} offset={i / Math.max(colors.length - 1, 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>

        {/* Soft breathing frame (wide faint stroke = glow, thin stroke = edge) */}
        <AnimatedRect {...rect} stroke="url(#edgeGrad)" strokeWidth={22} animatedProps={halo} />
        <AnimatedRect {...rect} stroke="url(#edgeGrad)" strokeWidth={2.5} animatedProps={outline} />

        {/* Two comets chasing around the frame */}
        <Comet rect={rect} perimeter={perimeter} progress={chaseA} length={perimeter * 0.22} gradient="url(#edgeGrad)" flare={flare} />
        <Comet rect={rect} perimeter={perimeter} progress={chaseB} length={perimeter * 0.14} gradient="url(#edgeGradRev)" flare={flare} reverse />
      </Svg>
    </View>
  );
}

function Comet({ rect, perimeter, progress, length, gradient, flare, reverse }: {
  rect: Record<string, string | number>;
  perimeter: number;
  progress: SharedValue<number>;
  length: number;
  gradient: string;
  flare: SharedValue<number>;
  reverse?: boolean;
}) {
  const dash = [length, perimeter - length];
  const offset = useAnimatedProps(() => ({
    strokeDashoffset: (reverse ? 1 : -1) * progress.value * perimeter,
  }));
  const wide = useAnimatedProps(() => ({
    strokeDashoffset: (reverse ? 1 : -1) * progress.value * perimeter,
    opacity: 0.32 + 0.35 * flare.value,
  }));
  return (
    <>
      <AnimatedRect {...rect} stroke={gradient} strokeWidth={26} strokeDasharray={dash} strokeLinecap="round" animatedProps={wide} />
      <AnimatedRect {...rect} stroke={gradient} strokeWidth={10} strokeDasharray={dash} strokeLinecap="round" opacity={0.6} animatedProps={offset} />
      <AnimatedRect {...rect} stroke={gradient} strokeWidth={3.5} strokeDasharray={dash} strokeLinecap="round" animatedProps={offset} />
    </>
  );
}
