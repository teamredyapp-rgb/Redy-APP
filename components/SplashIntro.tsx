/**
 * SplashIntro — launch animation shown each time the app opens.
 *
 * A shaded "3D" rocket fades in, slowly turns (perspective rotateY) while it
 * hovers with a flickering flame, then fires up and flies off along its nose
 * direction — shrinking as it recedes — through a soft bokeh starfield.
 * Calls `onDone` when finished (≈2.8 s).
 */

import { useEffect, useMemo, useState } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Rocket3D } from './Rocket3D';

const { width: SW, height: SH } = Dimensions.get('window');
const TILT_DEG    = 32;
const ROCKET_W    = 118;
const LAUNCH_AT   = 1500; // ms
const FADE_AT     = 2350;
const DONE_AT     = 2800;

// Bokeh starfield — seeded so it looks the same every launch
const STAR_COLORS = ['#ffffff', '#9fb7ff', '#ffd9a0', '#b6ffd9', '#ffb3c7'];
function makeStars(count: number) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: count }, () => {
    const big = rnd() < 0.25;
    return {
      x: rnd() * SW,
      y: rnd() * (SH + 200) - 100,
      r: big ? 4 + rnd() * 6 : 1 + rnd() * 2.2,
      color: Math.floor(rnd() * STAR_COLORS.length),
      o: big ? 0.18 + rnd() * 0.2 : 0.35 + rnd() * 0.5,
    };
  });
}

export function SplashIntro({ onDone }: { onDone: () => void }) {
  const stars = useMemo(() => makeStars(80), []);

  const [screenOp] = useState(() => new Animated.Value(1));
  const [starsOp] = useState(() => new Animated.Value(0));
  const [titleOp] = useState(() => new Animated.Value(0));
  const [taglineOp] = useState(() => new Animated.Value(0));
  const [enter] = useState(() => new Animated.Value(0)); // rocket appears
  const [spin] = useState(() => new Animated.Value(0)); // -1..1 slow turn
  const [bob] = useState(() => new Animated.Value(0)); // -1..1 hover
  const [flicker] = useState(() => new Animated.Value(1));
  const [burn] = useState(() => new Animated.Value(0)); // 0 idle → 1 full thrust
  const [launch] = useState(() => new Animated.Value(0)); // 0 → 1 flight

  useEffect(() => {
    const ease = Easing.inOut(Easing.sin);
    const loops = [
      Animated.loop(Animated.sequence([
        Animated.timing(spin, { toValue: 1,  duration: 1300, easing: ease, useNativeDriver: true }),
        Animated.timing(spin, { toValue: -1, duration: 1300, easing: ease, useNativeDriver: true }),
      ])),
      Animated.loop(Animated.sequence([
        Animated.timing(bob, { toValue: 1,  duration: 850, easing: ease, useNativeDriver: true }),
        Animated.timing(bob, { toValue: -1, duration: 850, easing: ease, useNativeDriver: true }),
      ])),
      Animated.loop(Animated.sequence(
        [0.86, 1.12, 0.94, 1.18, 0.9, 1.06].map(v =>
          Animated.timing(flicker, { toValue: v, duration: 70, easing: Easing.linear, useNativeDriver: true })),
      )),
    ];
    loops.forEach(l => l.start());

    Animated.parallel([
      Animated.timing(starsOp, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(titleOp, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(150),
        Animated.timing(taglineOp, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.delay(250),
        Animated.timing(enter, { toValue: 1, duration: 750, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.delay(LAUNCH_AT - 250),
        Animated.timing(burn, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.delay(LAUNCH_AT),
        Animated.timing(launch, { toValue: 1, duration: 900, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.delay(FADE_AT),
        Animated.timing(screenOp, { toValue: 0, duration: DONE_AT - FADE_AT - 30, useNativeDriver: true }),
      ]),
    ]).start();

    const timer = setTimeout(onDone, DONE_AT);
    return () => { clearTimeout(timer); loops.forEach(l => l.stop()); };
  }, [onDone]); // eslint-disable-line react-hooks/exhaustive-deps

  // Flight path follows the nose (tilted TILT_DEG clockwise from vertical)
  const rad = (TILT_DEG * Math.PI) / 180;
  const flight = 1100;
  const flyX = launch.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(rad) * flight] });
  const flyY = launch.interpolate({ inputRange: [0, 1], outputRange: [0, -Math.cos(rad) * flight] });
  const recede = launch.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }); // depth
  const enterY = enter.interpolate({ inputRange: [0, 1], outputRange: [70, 0] });
  const enterScale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  const spinY = spin.interpolate({ inputRange: [-1, 1], outputRange: ['-24deg', '24deg'] });
  const bobY = bob.interpolate({ inputRange: [-1, 1], outputRange: [-5, 5] });
  const flameScale = Animated.multiply(
    flicker,
    burn.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1.55] }),
  );
  const glowOp = burn.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.9] });

  // Stars slide down as the rocket climbs (parallax)
  const starsY = launch.interpolate({ inputRange: [0, 1], outputRange: [0, 140] });

  return (
    <Animated.View style={[styles.root, { opacity: screenOp }]} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: starsOp, transform: [{ translateY: starsY }] }]}>
        <Svg width={SW} height={SH}>
          <Defs>
            {STAR_COLORS.map((c, i) => (
              <RadialGradient key={c} id={`bokeh${i}`} cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0"   stopColor={c} stopOpacity="1" />
                <Stop offset="0.6" stopColor={c} stopOpacity="0.45" />
                <Stop offset="1"   stopColor={c} stopOpacity="0" />
              </RadialGradient>
            ))}
          </Defs>
          {stars.map((s, i) => (
            <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={`url(#bokeh${s.color})`} opacity={s.o} />
          ))}
        </Svg>
      </Animated.View>

      <View style={styles.center}>
        <Animated.Text style={[styles.title, { opacity: titleOp }]}>Redy</Animated.Text>
        <Animated.Text style={[styles.tagline, { opacity: taglineOp }]}>
          Your body. Your data. Your score.
        </Animated.Text>

        <Animated.View
          style={{
            opacity: enter,
            transform: [
              { translateX: flyX },
              { translateY: Animated.add(Animated.add(enterY, flyY), bobY) },
              { scale: Animated.multiply(enterScale, recede) },
              { rotate: `${TILT_DEG}deg` },
            ],
          }}
        >
          {/* Warm light the flame throws behind the rocket */}
          <Animated.View style={[styles.glow, { opacity: glowOp }]} />
          <Animated.View style={{ transform: [{ perspective: 800 }, { rotateY: spinY }] }}>
            <Rocket3D width={ROCKET_W} flameScale={flameScale} />
          </Animated.View>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0a0f1e',
    zIndex: 999,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: {
    fontSize: 72, fontWeight: '900', color: '#ffffff',
    letterSpacing: -2.5, marginBottom: 10,
  },
  tagline: {
    fontSize: 14, color: 'rgba(255,255,255,0.38)', fontWeight: '500',
    letterSpacing: 0.3, marginBottom: 28,
  },
  glow: {
    position: 'absolute',
    left: ROCKET_W * 0.5 - 60, top: (ROCKET_W * 440) / 200 * 0.72 - 50,
    width: 120, height: 120, borderRadius: 60,
    backgroundColor: 'rgba(255,140,40,0.22)',
    shadowColor: '#ff8a1f', shadowOpacity: 1, shadowRadius: 40, shadowOffset: { width: 0, height: 0 },
  },
});
