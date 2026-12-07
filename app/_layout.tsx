import 'react-native-url-polyfill/auto';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import 'react-native-reanimated';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { WorkoutProvider } from '@/lib/workoutContext';
import { AuthProvider } from '@/lib/authContext';
import { supabase } from '@/lib/supabase';
import { homeRouteFor } from '@/lib/onboardingStatus';
import { SplashIntro } from '@/components/SplashIntro';
import { devAutoSignIn, withPhoneFrameInsets } from '@/lib/devShortcuts';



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

          {!splashDone && <SplashIntro onDone={handleSplashDone} />}

          <StatusBar style="light" />
        </ThemeProvider>
      </WorkoutProvider>
    </AuthProvider>
  );
}
