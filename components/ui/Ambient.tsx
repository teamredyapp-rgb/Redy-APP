/**
 * The light behind the glass. Glass over flat black has nothing to show, so each
 * screen gets a fixed field of small dots (the same dots as the level orb) lit
 * from the top right and, more faintly, from the bottom left. Cards frost it as
 * they scroll over.
 */

import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, Mask, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';

const GRID = 14;

/** `dots={false}` keeps only the soft light, for a screen that has its own dot artwork. */
export function Ambient({ dots = true }: { dots?: boolean }) {
  const { c, scheme } = useTheme();
  const { width, height } = useWindowDimensions();
  const dark = scheme === 'dark';
  const ink = dark ? c.accent : c.accentFg;
  // Light mode needs far less: dark dots on a pale page read strongly
  const k = dark ? 1 : 0.45;

  const a = { cx: width * 0.94, cy: height * 0.12, r: width * 1.05 };
  const b = { cx: width * 0.02, cy: height * 0.9, r: width * 0.9 };

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Defs>
          <Pattern id="ambDots" width={GRID} height={GRID} patternUnits="userSpaceOnUse">
            <Circle cx={GRID / 2} cy={GRID / 2} r={1.3} fill={ink} />
          </Pattern>
          <RadialGradient id="ambFadeA" cx={a.cx} cy={a.cy} r={a.r} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#fff" stopOpacity={0.58 * k} />
            <Stop offset="0.55" stopColor="#fff" stopOpacity={0.3 * k} />
            <Stop offset="1" stopColor="#fff" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="ambFadeB" cx={b.cx} cy={b.cy} r={b.r} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#fff" stopOpacity={0.55 * k} />
            <Stop offset="1" stopColor="#fff" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="ambGlowA" cx={a.cx} cy={a.cy} r={a.r * 0.8} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={ink} stopOpacity={0.2 * k} />
            <Stop offset="1" stopColor={ink} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="ambGlowB" cx={b.cx} cy={b.cy} r={b.r * 0.8} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={ink} stopOpacity={0.13 * k} />
            <Stop offset="1" stopColor={ink} stopOpacity={0} />
          </RadialGradient>
          <Mask id="ambMask" x={0} y={0} width={width} height={height} maskUnits="userSpaceOnUse">
            <Rect width={width} height={height} fill="url(#ambFadeA)" />
            <Rect width={width} height={height} fill="url(#ambFadeB)" />
          </Mask>
        </Defs>
        <Rect width={width} height={height} fill="url(#ambGlowA)" />
        <Rect width={width} height={height} fill="url(#ambGlowB)" />
        {dots && <Rect width={width} height={height} fill="url(#ambDots)" mask="url(#ambMask)" />}
      </Svg>
    </View>
  );
}
