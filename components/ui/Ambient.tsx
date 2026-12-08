/**
 * The light behind the glass. Glass over a flat page has nothing to show, so each
 * screen gets a fixed graphite backdrop: grey at the top that falls away to the
 * page colour, with a soft white light from the top left. Cards frost it as they
 * scroll over.
 */

import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';

/** The grey at the top of the screen and the strength of the light. */
const TONE = {
  dark: { top: '#171717', light: 0.2 },
  light: { top: '#E6E6E1', light: 0.85 },
} as const;

export function Ambient() {
  const { c, scheme } = useTheme();
  const { width, height } = useWindowDimensions();
  const tone = TONE[scheme];

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="ambFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={tone.top} />
            <Stop offset="0.72" stopColor={c.bg} />
          </LinearGradient>
          <RadialGradient id="ambLight">
            <Stop offset="0" stopColor="#fff" stopOpacity={tone.light} />
            <Stop offset="0.65" stopColor="#fff" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#ambFade)" />
        {/* The gradient fills its rect edge to edge, so this rect shapes the light: an ellipse centred on the top edge */}
        <Rect x={-0.95 * width} y={-0.6 * height} width={2.2 * width} height={1.2 * height} fill="url(#ambLight)" />
      </Svg>
    </View>
  );
}
