import 'react-native-url-polyfill/auto';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import 'react-native-reanimated';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { WorkoutProvider } from '@/lib/workoutContext';
import { AuthProvider } from '@/lib/authContext';
import { supabase } from '@/lib/supabase';
import { homeRouteFor } from '@/lib/onboardingStatus';
import { devAutoSignIn, withPhoneFrameInsets } from '@/lib/devShortcuts';

const ACCENT  = '#4a90e2';


// ─── Trail Particle ────────────────────────────────────────────────────────────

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

// ─── Splash Overlay ────────────────────────────────────────────────────────────

const PARTICLES = [
  { delay:    0, size: 8, offsetX:  0  },
  { delay:   60, size: 6, offsetX: -7  },
  { delay:   60, size: 6, offsetX:  7  },
  { delay:  120, size: 5, offsetX: -13 },
  { delay:  120, size: 5, offsetX:  13 },
  { delay:  180, size: 4, offsetX: -5  },
  { delay:  180, size: 4, offsetX:  5  },
  { delay:  240, size: 3, offsetX: -9  },
  { delay:  240, size: 3, offsetX:  9  },
];

function SplashOverlay({ onDone }: { onDone: () => void }) {
  const titleOp   = useRef(new Animated.Value(0)).current;
  const taglineOp = useRef(new Animated.Value(0)).current;
  const rocketOp  = useRef(new Animated.Value(0)).current;
  const rocketY   = useRef(new Animated.Value(0)).current;
  const glowOp    = useRef(new Animated.Value(0)).current;
  const screenOp  = useRef(new Animated.Value(1)).current;

  useEffect(() => {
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

    Animated.sequence([
      Animated.delay(950),
      Animated.timing(glowOp, { toValue: 1, duration: 300, useNativeDriver: true }),
    ]).start();

    Animated.sequence([
      Animated.delay(1000),
      Animated.timing(rocketY, {
        toValue: -22, duration: 450,
        easing: Easing.out(Easing.quad), useNativeDriver: true,
      }),
      Animated.timing(rocketY, {
        toValue: -680, duration: 720,
        easing: Easing.in(Easing.cubic), useNativeDriver: true,
      }),
    ]).start();

    Animated.sequence([
      Animated.delay(2100),
      Animated.timing(screenOp, { toValue: 0, duration: 420, useNativeDriver: true }),
    ]).start();

    const timer = setTimeout(onDone, 2550);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <Animated.View style={[splS.root, { opacity: screenOp }]}>
      <View style={splS.center}>
        <Animated.Text style={[splS.title, { opacity: titleOp }]}>Redy</Animated.Text>
        <Animated.Text style={[splS.tagline, { opacity: taglineOp }]}>
          Your body. Your data. Your score.
        </Animated.Text>

        <View style={splS.rocketWrap}>
          <Animated.View
            style={[splS.glowHalo, { opacity: glowOp, transform: [{ translateY: rocketY }] }]}
          />
          <Animated.Text
            style={[splS.rocket, { opacity: rocketOp, transform: [{ translateY: rocketY }] }]}
          >
            🚀
          </Animated.Text>

          <View style={splS.particleAnchor} pointerEvents="none">
            {PARTICLES.map((p, i) => (
              <TrailParticle
                key={i}
                delay={p.delay + 1000}
                size={p.size}
                offsetX={p.offsetX}
              />
            ))}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

const splS = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0a0f1e',
    zIndex: 999,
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
  rocketWrap: {
    width: 80,
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  particleAnchor: {
    position: 'absolute',
    top: 56,
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

// ─── Root Layout ───────────────────────────────────────────────────────────────

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const colorScheme  = useColorScheme();
  const [splashDone, setSplashDone] = useState(false);

  const isMounted      = useRef(false);
  const recoveryMode   = useRef(false); // set when PASSWORD_RECOVERY deep link detected
  const splashDoneRef  = useRef(false); // mirror of splashDone state for use in closures

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  useEffect(() => { splashDoneRef.current = splashDone; }, [splashDone]);


  // ── Deep link handler (password recovery + magic link + email verification)
  useEffect(() => {
    async function handleAuthUrl(url: string) {
      if (!url) return;

      // PKCE flow: URL contains ?code=xxx
      const codeMatch = url.match(/[?&]code=([^&\s]+)/);
      if (codeMatch) {
        const { data: exchanged, error } = await supabase.auth.exchangeCodeForSession(codeMatch[1]);
        // PASSWORD_RECOVERY is routed by the auth listener below; a normal sign-in goes home.
        if (!error && !recoveryMode.current && exchanged.session?.user && splashDoneRef.current && isMounted.current) {
          setTimeout(async () => {
            if (recoveryMode.current || !isMounted.current) return;
            router.replace(await homeRouteFor(exchanged.session!.user.id));
          }, 0);
        }
        return;
      }

      // Implicit flow: URL contains #access_token=xxx
      const fragment = url.split('#')[1];
      if (!fragment) return;
      const params       = new URLSearchParams(fragment);
      const accessToken  = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      const type         = params.get('type');
      if (!accessToken || !refreshToken) return;

      const { data: linked } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });

      if (type === 'recovery') {
        recoveryMode.current = true;
        if (splashDoneRef.current && isMounted.current) {
          router.replace('/reset-password');
        }
      }
      // Magic link / email confirmation: go into the app once the splash is done
      else if (linked.session?.user && splashDoneRef.current && isMounted.current) {
        router.replace(await homeRouteFor(linked.session.user.id));
      }
    }

    // App opened cold from a deep link
    Linking.getInitialURL().then(url => { if (url) handleAuthUrl(url); });

    // Deep link received while app is already open
    const sub = Linking.addEventListener('url', ({ url }) => handleAuthUrl(url));
    return () => sub.remove();
  }, []);

  // ── Auth state changes ────────────────────────────────────────────────────
  useEffect(() => {
    // NOTE: never await Supabase calls directly inside this callback — Supabase holds
    // its auth lock while it runs, so a query here can deadlock every later request.
    // Anything async is deferred with setTimeout so it runs after the lock is released.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted.current) return;

      if (event === 'PASSWORD_RECOVERY') {
        recoveryMode.current = true;
        if (splashDoneRef.current) router.replace('/reset-password');
      }

      if (event === 'SIGNED_OUT' && splashDoneRef.current) {
        router.replace('/login');
      }

      // SIGNED_IN is deliberately NOT handled here: Supabase re-sends it for existing
      // sessions, which used to yank the user back to Home. The login screen and the
      // deep-link handler above navigate explicitly after a successful sign-in.
    });
    return () => subscription.unsubscribe();
  }, []);

  // ── After splash animation completes ─────────────────────────────────────
  const handleSplashDone = useCallback(async () => {
    setSplashDone(true);

    // If a recovery deep link was received during the splash, go straight there
    if (recoveryMode.current) {
      router.replace('/reset-password');
      return;
    }

    try {
      await devAutoSignIn();
      const { data: { session } } = await supabase.auth.getSession();
      if (!isMounted.current) return;
      if (!session) {
        router.replace('/login');
        return;
      }
      const route = await homeRouteFor(session.user.id);
      if (isMounted.current) router.replace(route);
    } catch {
      if (isMounted.current) router.replace('/login');
    }
  }, []);

  return withPhoneFrameInsets(
    <AuthProvider>
      <WorkoutProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <Stack>
            <Stack.Screen name="(tabs)"          options={{ headerShown: false }} />
            <Stack.Screen name="onboarding"      options={{ headerShown: false, animation: 'none' }} />
            <Stack.Screen name="login"           options={{ headerShown: false, animation: 'none' }} />
            <Stack.Screen name="signup"          options={{ headerShown: false, animation: 'none' }} />
            <Stack.Screen name="verify-email"    options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="forgot-password" options={{ headerShown: false, animation: 'slide_from_right' }} />
            <Stack.Screen name="reset-password"  options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="exercise/[id]"   options={{ headerShown: false, gestureEnabled: true, animation: 'slide_from_right' }} />
            <Stack.Screen name="workout"         options={{ headerShown: false, gestureEnabled: true, animation: 'slide_from_right' }} />
          </Stack>

          {!splashDone && <SplashOverlay onDone={handleSplashDone} />}

          <StatusBar style="light" />
        </ThemeProvider>
      </WorkoutProvider>
    </AuthProvider>
  );
}
