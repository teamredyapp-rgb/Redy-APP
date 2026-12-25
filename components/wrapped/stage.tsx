/**
 * What every Wrapped slide is built from: a drawn sheet that is scaled to the phone,
 * words that stand at the bottom of it, and numbers as large as the screen allows.
 */

import { useId, useMemo, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { BigName, type Ink } from '@/components/ui/figures';
import { bigNumber } from '@/lib/bigNumber';
import { font } from '@/theme';

/** Every slide was drawn on a screen this size, with this much taken at the top and the bottom. */
const DRAWN = { width: 393, height: 852, top: 54, bottom: 34 };
export const PAD = 20;
/** Below this `k` the phone is short: the words need some of the picture's room. */
export const SHORT = 0.85;

/** Words on a slide that is filled with one colour. */
export const DARK_INK: Ink = { text: '#0A0A0A', muted: 'rgba(10,10,10,0.78)', line: 'rgba(10,10,10,0.28)' };

/** `k` is how much bigger this phone is than the drawing, `room` how wide the words can be. */
export function useStage() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const k = Math.min(width / DRAWN.width, (height - insets.top - insets.bottom) / (DRAWN.height - DRAWN.top - DRAWN.bottom), 1.25);
  return { k, room: width - PAD * 2, width, insets };
}

/** A layer in the drawing's own measures: put things at their place times `k`. */
export function Sheet({ children }: { children: ReactNode }) {
  const { k, width, insets } = useStage();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute', top: insets.top - DRAWN.top * k, left: (width - DRAWN.width * k) / 2,
        width: DRAWN.width * k, height: DRAWN.height * k,
      }}
    >
      {children}
    </View>
  );
}

/** The words of a slide, standing on its bottom edge. */
export function Words({ children, art, fill, footer }: {
  children: ReactNode;
  /** Behind the words, from edge to edge. */
  art?: ReactNode;
  fill?: string;
  /** Something is pinned under the slide, so it doesn't end at the edge of the screen. */
  footer?: boolean;
}) {
  const { k, insets } = useStage();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: fill ?? '#000000' }]}>
      {art}
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: PAD, paddingBottom: footer ? 0 : insets.bottom + 20 * k }}>
        {children}
      </View>
    </View>
  );
}

/** The big name of a slide. */
export function Title({ children, size, style, ...rest }: {
  children: string; end?: string; size: number; color?: string; endColor?: string; style?: StyleProp<ViewStyle>;
}) {
  // Room for the last letter's own margin, so a line that fits as drawn doesn't break
  return <View style={[{ marginRight: -8 }, style]}><BigName size={size} line={0.84} maxFontSizeMultiplier={1} {...rest}>{children}</BigName></View>;
}

/** A plain sentence. A short phone gets it a little smaller, never below 16. */
export function Say({ children, size = 20, color, style }: { children: ReactNode; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const fontSize = Math.round(Math.max(size * Math.min(useStage().k, 1), 16));
  return (
    <Txt tone="soft" maxFontSizeMultiplier={1.2} style={[{ fontFamily: font.semibold, fontSize, lineHeight: Math.round(fontSize * 1.3) }, !!color && { color }, style]}>
      {children}
    </Txt>
  );
}

/** Where a CSS gradient at `angle` degrees starts and ends in a box. */
function across(angle: number, w: number, h: number) {
  const a = (angle * Math.PI) / 180;
  const half = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2;
  const [dx, dy] = [Math.sin(a) * half, -Math.cos(a) * half];
  return { x1: w / 2 - dx, y1: h / 2 - dy, x2: w / 2 + dx, y2: h / 2 + dy };
}

/** A number drawn as a shape: as tall as `maxHeight`, or as wide as `width` if that comes first. */
export function HugeNumber({ n, width, maxHeight, color, metal, tracking = -18, style }: {
  n: number; width: number; maxHeight: number; color: string;
  /** Light, middle and dark of a metal, instead of one colour. */
  metal?: readonly [string, string, string];
  tracking?: number; style?: StyleProp<ViewStyle>;
}) {
  const id = useId().replace(/\W/g, '');
  const number = useMemo(() => bigNumber(n, { width, maxHeight, left: 0, tracking, top: () => 0 }), [n, width, maxHeight, tracking]);
  return (
    <View accessible accessibilityLabel={n.toLocaleString()} style={[{ width: number.width, height: number.height }, style]}>
      <Svg width={number.width} height={number.height}>
        {metal && (
          <Defs>
            <LinearGradient id={id} gradientUnits="userSpaceOnUse" {...across(150, number.width, number.height)}>
              <Stop offset="0.04" stopColor={metal[0]} />
              <Stop offset="0.38" stopColor={metal[1]} />
              <Stop offset="0.72" stopColor={metal[2]} />
              <Stop offset="1" stopColor={metal[1]} />
            </LinearGradient>
          </Defs>
        )}
        <Path d={number.path} fill={metal ? `url(#${id})` : color} />
      </Svg>
    </View>
  );
}
