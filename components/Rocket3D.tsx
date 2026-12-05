/**
 * Rocket3D — a retro rocket drawn with layered SVG gradients so it reads as a
 * lit, three-dimensional object: red nose cone, riveted metal body with bands,
 * porthole, three red fins and a glowing flame.
 *
 * Drawn upright; the parent rotates / moves it. `flameScale` lets the parent
 * animate the flame (flicker, launch burn).
 */

import { Animated, StyleSheet, View } from 'react-native';
import Svg, {
  Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop,
} from 'react-native-svg';

const VB_W = 200;
const VB_H = 440;

// Points along a band (an elliptical seam wrapping the body), for rivets
function bandRivets(y: number, left: number, right: number, sag: number, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;                 // 0..1 across the visible front
    const x = left + (right - left) * t;
    const yy = y + sag * Math.sin(Math.PI * t);  // seam bows toward the viewer
    const facing = Math.sin(Math.PI * t);         // 0 at edges, 1 in the middle
    return { x, y: yy, r: 1.4 + facing * 1.1, o: 0.35 + facing * 0.65 };
  });
}

const BANDS = [
  { y: 128, left: 62,  right: 138, sag: 9  }, // nose joint
  { y: 178, left: 55,  right: 145, sag: 11 },
  { y: 262, left: 63,  right: 137, sag: 9  },
];

export function Rocket3D({ width, flameScale }: { width: number; flameScale: Animated.Value | Animated.AnimatedInterpolation<number> }) {
  const height = (width * VB_H) / VB_W;

  return (
    <View style={{ width, height }}>
      {/* Flame sits behind the rocket and stretches from the nozzle */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transformOrigin: '50% 73%', transform: [{ scaleY: flameScale }, { scaleX: Animated.add(0.55, Animated.multiply(flameScale, 0.45)) }] },
        ]}
      >
        <Svg width={width} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`}>
          <Defs>
            <RadialGradient id="flameGlow" cx="50%" cy="20%" rx="60%" ry="55%">
              <Stop offset="0" stopColor="#ffb340" stopOpacity="0.75" />
              <Stop offset="1" stopColor="#ff6a00" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="flameCore" cx="50%" cy="15%" rx="55%" ry="85%">
              <Stop offset="0"    stopColor="#fffbe0" />
              <Stop offset="0.35" stopColor="#ffe14a" />
              <Stop offset="0.75" stopColor="#ff9a1f" />
              <Stop offset="1"    stopColor="#ff5a00" stopOpacity="0.85" />
            </RadialGradient>
          </Defs>
          <Ellipse cx="100" cy="370" rx="62" ry="78" fill="url(#flameGlow)" />
          <Path d="M76 318 C70 350 86 392 100 432 C114 392 130 350 124 318 Z" fill="url(#flameCore)" />
        </Svg>
      </Animated.View>

      <Svg width={width} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`} style={StyleSheet.absoluteFill}>
        <Defs>
          {/* Cylindrical metal: dark rim → bright highlight → falloff */}
          <LinearGradient id="metal" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0"    stopColor="#5b5650" />
            <Stop offset="0.18" stopColor="#c9c3ba" />
            <Stop offset="0.32" stopColor="#fbf8f2" />
            <Stop offset="0.5"  stopColor="#d6d0c6" />
            <Stop offset="0.78" stopColor="#968f85" />
            <Stop offset="1"    stopColor="#4a4540" />
          </LinearGradient>
          <LinearGradient id="metalShadeV" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0"   stopColor="#000" stopOpacity="0" />
            <Stop offset="0.7" stopColor="#000" stopOpacity="0.05" />
            <Stop offset="1"   stopColor="#000" stopOpacity="0.35" />
          </LinearGradient>
          <LinearGradient id="red" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0"    stopColor="#5e0b0b" />
            <Stop offset="0.3"  stopColor="#d8302b" />
            <Stop offset="0.45" stopColor="#f0574c" />
            <Stop offset="0.75" stopColor="#a8191a" />
            <Stop offset="1"    stopColor="#4d0808" />
          </LinearGradient>
          <RadialGradient id="noseShine" cx="38%" cy="35%" rx="45%" ry="55%">
            <Stop offset="0" stopColor="#ff8f80" stopOpacity="0.55" />
            <Stop offset="1" stopColor="#ff8f80" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id="finL" x1="1" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#e2403a" />
            <Stop offset="1" stopColor="#6d0e0e" />
          </LinearGradient>
          <LinearGradient id="finR" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#b52220" />
            <Stop offset="1" stopColor="#4a0707" />
          </LinearGradient>
          <RadialGradient id="glass" cx="38%" cy="35%" rx="70%" ry="70%">
            <Stop offset="0"   stopColor="#8a95c8" />
            <Stop offset="0.5" stopColor="#3d4677" />
            <Stop offset="1"   stopColor="#1a1f3d" />
          </RadialGradient>
          <RadialGradient id="ring" cx="40%" cy="38%" rx="65%" ry="65%">
            <Stop offset="0"   stopColor="#ff6b5e" />
            <Stop offset="0.6" stopColor="#c11f1d" />
            <Stop offset="1"   stopColor="#5a0909" />
          </RadialGradient>
          <RadialGradient id="rivet" cx="35%" cy="30%" rx="70%" ry="70%">
            <Stop offset="0"   stopColor="#ffffff" />
            <Stop offset="0.5" stopColor="#bdb6ab" />
            <Stop offset="1"   stopColor="#5a544c" />
          </RadialGradient>
        </Defs>

        {/* Back fin (behind the body) */}
        <Path d="M128 236 C150 252 168 288 170 336 C160 330 150 322 140 316 C138 290 134 262 128 236 Z" fill="url(#finR)" />

        {/* Body */}
        <Path d="M62 128 C52 182 52 246 70 302 L130 302 C148 246 148 182 138 128 Z" fill="url(#metal)" />
        <Path d="M62 128 C52 182 52 246 70 302 L130 302 C148 246 148 182 138 128 Z" fill="url(#metalShadeV)" />
        {/* Soft specular streak + rim light */}
        <Path d="M76 140 C70 186 70 240 80 290" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="5" strokeLinecap="round" fill="none" />
        <Path d="M60 150 C54 196 55 244 68 290" stroke="#c8ffd8" strokeOpacity="0.25" strokeWidth="2" fill="none" />

        {/* Metal bands (seams) with rivets */}
        {BANDS.map((b, i) => (
          <G key={i}>
            <Path
              d={`M${b.left} ${b.y} Q100 ${b.y + b.sag * 2} ${b.right} ${b.y}`}
              stroke="#3d3934" strokeOpacity="0.55" strokeWidth="2.2" fill="none"
            />
            <Path
              d={`M${b.left} ${b.y + 2.5} Q100 ${b.y + 2.5 + b.sag * 2} ${b.right} ${b.y + 2.5}`}
              stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1" fill="none"
            />
            {bandRivets(b.y + 6, b.left + 4, b.right - 4, b.sag * 1.0, 9).map((r, j) => (
              <Circle key={j} cx={r.x} cy={r.y} r={r.r} fill="url(#rivet)" opacity={r.o} />
            ))}
          </G>
        ))}

        {/* Porthole */}
        <Circle cx="114" cy="212" r="23" fill="url(#ring)" />
        <Circle cx="114" cy="212" r="23" fill="none" stroke="#3a0606" strokeOpacity="0.6" strokeWidth="1.5" />
        <Circle cx="114" cy="212" r="15.5" fill="url(#glass)" />
        <Circle cx="114" cy="212" r="15.5" fill="none" stroke="#120f22" strokeWidth="1.5" />
        <Ellipse cx="108" cy="205" rx="5.5" ry="3.5" fill="#ffffff" opacity="0.55" transform="rotate(-30 108 205)" />

        {/* Nose cone */}
        <Path d="M62 130 C60 84 84 40 100 22 C116 40 140 84 138 130 C116 137 84 137 62 130 Z" fill="url(#red)" />
        <Path d="M62 130 C60 84 84 40 100 22 C116 40 140 84 138 130 C116 137 84 137 62 130 Z" fill="url(#noseShine)" />

        {/* Nozzle (ribbed red skirt) */}
        <Path d="M72 300 L128 300 L122 326 L78 326 Z" fill="url(#red)" />
        {[307, 314, 321].map(y => (
          <Path key={y} d={`M${74 + (y - 300) * 0.22} ${y} Q100 ${y + 4} ${126 - (y - 300) * 0.22} ${y}`}
            stroke="#3a0606" strokeOpacity="0.5" strokeWidth="1.4" fill="none" />
        ))}

        {/* Left fin */}
        <Path d="M66 236 C44 254 30 290 30 340 C40 333 52 324 62 318 C62 292 64 264 66 236 Z" fill="url(#finL)" />
        <Path d="M66 236 C46 254 34 288 33 334" stroke="#ff8a7e" strokeOpacity="0.45" strokeWidth="2" fill="none" />

        {/* Front fin (facing the viewer) */}
        <Path d="M88 266 C82 300 82 338 90 374 C96 378 104 378 110 374 C118 338 118 300 112 266 Z" fill="url(#red)" />
        <Path d="M93 274 C88 304 88 336 94 368" stroke="#ff8a7e" strokeOpacity="0.5" strokeWidth="2" fill="none" />
        <Path d="M110 270 C115 302 115 338 108 372" stroke="#3a0606" strokeOpacity="0.45" strokeWidth="1.5" fill="none" />
      </Svg>
    </View>
  );
}
