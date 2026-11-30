import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

const OB_KEY = 'onboardingComplete';
const ACCENT  = '#4a90e2';

// ─── Trail Particle ────────────────────────────────────────────────────────────
// Each particle appears below the rocket just as it lifts, then drifts down and
// fades out — creating the exhaust trail effect.

function TrailParticle({
  delay, size, offsetX,
}: { delay: number; size: number; offsetX: number }) {
  const op = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(op, { toValue: 1, duration: 80, useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(ty, {
          toValue: 22 + size * 5,
          duration: 620,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(120),
          Animated.timing(op, { toValue: 0, duration: 480, useNativeDriver: true }),
        ]),
      ]),
    ]).start();
  }, []);

  return (
    <Animated.View
      style={[
        ptS.dot,
        {
          width: size, height: size, borderRadius: size / 2,
          opacity: op,
          transform: [{ translateX: offsetX }, { translateY: ty }],
        },
      ]}
    />
  );
}

const ptS = StyleSheet.create({
  dot: {
    position: 'absolute',
    backgroundColor: ACCENT,
    shadowColor: ACCENT,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 6,
  },
});

// ─── Splash Screen ─────────────────────────────────────────────────────────────

// Trail particles: staggered, spread into a cone below the rocket
const PARTICLES = [
  { delay:   0, size: 8, offsetX:  0   },
  { delay:  60, size: 6, offsetX: -7   },
  { delay:  60, size: 6, offsetX:  7   },
  { delay: 120, size: 5, offsetX: -13  },
  { delay: 120, size: 5, offsetX:  13  },
  { delay: 180, size: 4, offsetX: -5   },
  { delay: 180, size: 4, offsetX:  5   },
  { delay: 240, size: 3, offsetX: -9   },
  { delay: 240, size: 3, offsetX:  9   },
];

export default function SplashScreen() {
  const titleOp   = useRef(new Animated.Value(0)).current;
  const taglineOp = useRef(new Animated.Value(0)).current;
  const rocketOp  = useRef(new Animated.Value(0)).current;
  const rocketY   = useRef(new Animated.Value(0)).current;
  const glowOp    = useRef(new Animated.Value(0)).current;
  const screenOp  = useRef(new Animated.Value(1)).current;

  // Offset added to particles so they anchor to the rocket's starting position
  const particleBaseY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // ── Phase 1: Fade in title + tagline + rocket (0–800ms) ────────────────
    Animated.parallel([
      Animated.timing(titleOp, {
        toValue: 1, duration: 700,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(150),
        Animated.timing(taglineOp, {
          toValue: 1, duration: 600,
          easing: Easing.out(Easing.cubic), useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(250),
        Animated.timing(rocketOp, {
          toValue: 1, duration: 500,
          easing: Easing.out(Easing.quad), useNativeDriver: true,
        }),
      ]),
    ]).start();

    // ── Phase 2: Glow appears just before lift (950ms) ──────────────────────
    Animated.sequence([
      Animated.delay(950),
      Animated.timing(glowOp, {
        toValue: 1, duration: 300, useNativeDriver: true,
      }),
    ]).start();

    // ── Phase 3: Rocket lifts slowly then blasts off (1000ms) ──────────────
    Animated.sequence([
      Animated.delay(1000),
      // Slow hover lift
      Animated.timing(rocketY, {
        toValue: -22, duration: 450,
        easing: Easing.out(Easing.quad), useNativeDriver: true,
      }),
      // Blast off — accelerate upward off screen
      Animated.timing(rocketY, {
        toValue: -680, duration: 720,
        easing: Easing.in(Easing.cubic), useNativeDriver: true,
      }),
    ]).start();

    // ── Phase 4: Fade out screen and navigate (2150ms) ─────────────────────
    Animated.sequence([
      Animated.delay(2100),
      Animated.timing(screenOp, {
        toValue: 0, duration: 420, useNativeDriver: true,
      }),
    ]).start();

    // Navigate after fade — separate timer so it fires even if animation
    // is interrupted (e.g. hot reload during dev)
    const navTimer = setTimeout(async () => {
      try {
        const done = await AsyncStorage.getItem(OB_KEY);
        router.replace(done === 'true' ? '/(tabs)' : '/onboarding');
      } catch {
        router.replace('/onboarding');
      }
    }, 2550);

    return () => clearTimeout(navTimer);
  }, []);

  return (
    <Animated.View style={[s.root, { opacity: screenOp }]}>
      <View style={s.center}>

        {/* Title */}
        <Animated.Text style={[s.title, { opacity: titleOp }]}>
          Redy
        </Animated.Text>

        {/* Tagline */}
        <Animated.Text style={[s.tagline, { opacity: taglineOp }]}>
          Your body. Your data. Your score.
        </Animated.Text>

        {/* Rocket + glow + particle trail */}
        <View style={s.rocketWrap}>
          {/* Blue glow halo behind rocket — fades in just before lift */}
          <Animated.View style={[s.glowHalo, { opacity: glowOp, transform: [{ translateY: rocketY }] }]} />

          {/* Rocket emoji — lifts and exits upward */}
          <Animated.Text style={[s.rocket, { opacity: rocketOp, transform: [{ translateY: rocketY }] }]}>
            🚀
          </Animated.Text>

          {/* Particle trail anchor — fixed at rocket's original Y so
              particles appear to fall away as the rocket ascends */}
          <View style={s.particleAnchor} pointerEvents="none">
            {PARTICLES.map((p, i) => (
              // delay + 1000ms to sync with the rocket lift start
              <TrailParticle key={i} delay={p.delay + 1000} size={p.size} offsetX={p.offsetX} />
            ))}
          </View>
        </View>

      </View>
    </Animated.View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0a0f1e',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 72,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -2.5,
    marginBottom: 10,
  },
  tagline: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.38)',
    fontWeight: '500',
    letterSpacing: 0.3,
    marginBottom: 48,
  },

  // Rocket container — fixed size so particleAnchor top: is predictable
  rocketWrap: {
    width: 80,
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Soft blue glow disc behind the rocket
  glowHalo: {
    position: 'absolute',
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(74,144,226,0.18)',
    shadowColor: ACCENT,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 28,
  },

  rocket: {
    fontSize: 52,
    lineHeight: 64,
  },

  // Anchor point for particles — sits just below the rocket centre
  particleAnchor: {
    position: 'absolute',
    top: 56,           // roughly the bottom edge of the 52px rocket emoji
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
