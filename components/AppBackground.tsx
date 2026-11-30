import { Dimensions, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

const { width: W, height: H } = Dimensions.get('window');

/**
 * Full-screen background with a deep electric-blue radial glow emanating
 * from the center bottom of the screen — where the + button lives.
 * Drop this as the first child of any screen's root <View>.
 */
export function AppBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Base: pure dark navy */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0a0f1e' }]} />
      {/* Radial glow: electric blue rising from center-bottom */}
      <Svg
        style={StyleSheet.absoluteFill}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
      >
        <Defs>
          <RadialGradient
            id="bgGlow"
            cx="50%"
            cy="100%"
            rx="80%"
            ry="75%"
            gradientUnits="objectBoundingBox"
          >
            <Stop offset="0%"   stopColor="#1a3a6e" stopOpacity="1"   />
            <Stop offset="40%"  stopColor="#1a3a6e" stopOpacity="0.6" />
            <Stop offset="75%"  stopColor="#0d1a34" stopOpacity="0.3" />
            <Stop offset="100%" stopColor="#0a0f1e" stopOpacity="0"   />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill="url(#bgGlow)" />
      </Svg>
    </View>
  );
}
