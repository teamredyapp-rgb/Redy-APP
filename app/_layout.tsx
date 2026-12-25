import 'react-native-url-polyfill/auto';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { BigShouldersDisplay_800ExtraBold, BigShouldersDisplay_900Black } from '@expo-google-fonts/big-shoulders-display';
import { Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold } from '@expo-google-fonts/figtree';
import * as Linking from 'expo-linking';
import { ReduceMotion, ReducedMotionConfig } from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { UndoToastProvider } from '@/components/ui/UndoToast';
import { font, useTheme } from '@/theme';
import { WorkoutProvider } from '@/lib/workoutContext';
import { AuthProvider } from '@/lib/authContext';
import { supabase } from '@/lib/supabase';
import { homeRouteFor } from '@/lib/onboardingStatus';
import { SplashIntro } from '@/components/SplashIntro';
import { AccountGateHost, goHome, isGuestBrowsing } from '@/lib/accountGate';
import { devAutoSignIn, withPhoneFrameInsets } from '@/lib/devShortcuts';



// ─── Invite links ──────────────────────────────────────────────────────────────
// The splash screen replaces whatever route a cold-start link opened, so the
// friend / Link Up invite is re-opened after it.

async function inviteFromInitialUrl() {
  const url = await Linking.getInitialURL().catch(() => null);
  if (!url) return null;
  const { path, queryParams } = Linking.parse(url);
  const p = (path ?? '').replace(/^\/+/, '');
  if (p === 'friends' && typeof queryParams?.invite === 'string') {
    return { pathname: '/friends' as const, params: { invite: queryParams.invite } };
  }
  if (p === 'partner' && typeof queryParams?.join === 'string') {
    return { pathname: '/partner' as const, params: { join: queryParams.join } };
  }
  return null;
}

// ─── Root Layout ───────────────────────────────────────────────────────────────

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const { scheme, c } = useTheme();

  // React Navigation paints its own backgrounds, headers and borders from this
  const navTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: { ...base.colors, primary: c.accentFg, background: c.bg, card: c.bg, text: c.text, border: c.line, notification: c.danger },
      fonts: {
        regular: { fontFamily: font.regular, fontWeight: '400' as const },
        medium: { fontFamily: font.semibold, fontWeight: '600' as const },
        bold: { fontFamily: font.bold, fontWeight: '700' as const },
        heavy: { fontFamily: font.bold, fontWeight: '700' as const },
      },
    };
  }, [scheme, c]);
  const [splashDone, setSplashDone] = useState(false);

  // Walkout's typefaces. Nothing is drawn until they are ready: on a phone, text sized with the
  // system font keeps that width after the real font arrives, which cuts words off.
  const [fontsLoaded, fontError] = useFonts({
    BigShouldersDisplay_800ExtraBold, BigShouldersDisplay_900Black,
    Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold,
  });
  // A failed font load still opens the app, in the system font
  const fontsReady = fontsLoaded || !!fontError;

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
            goHome(await homeRouteFor(exchanged.session!.user.id));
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
        goHome(await homeRouteFor(linked.session.user.id));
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
        router.replace('/welcome');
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
        // No account yet: returning guests go straight in, everyone else starts at the
        // welcome screen (sign-in, one tap further, has a "Look around first" link).
        const guest = await isGuestBrowsing();
        router.replace(guest ? '/(tabs)' : '/welcome');
        // A guest opening an invite still lands on it (it explains how to join)
        const invite = guest ? await inviteFromInitialUrl() : null;
        if (invite && isMounted.current) router.push(invite);
        return;
      }
      const route = await homeRouteFor(session.user.id);
      if (!isMounted.current) return;
      router.replace(route);

      // Opened cold from a friend / Link Up invite? Go there once the app is ready.
      const invite = route === '/(tabs)' ? await inviteFromInitialUrl() : null;
      if (invite && isMounted.current) router.push(invite);
    } catch {
      if (isMounted.current) router.replace('/welcome');
    }
  }, []);

  if (!fontsReady) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  return withPhoneFrameInsets(
    <GestureHandlerRootView style={{ flex: 1 }}>
    <AuthProvider>
      <WorkoutProvider>
        <ThemeProvider value={navTheme}>
          <ReducedMotionConfig mode={ReduceMotion.System} />
          <UndoToastProvider>
          <Stack screenOptions={{ contentStyle: { backgroundColor: c.bg } }}>
            <Stack.Screen name="(tabs)"          options={{ headerShown: false }} />
            <Stack.Screen name="onboarding"      options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="welcome"         options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="login"           options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="signup"          options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="verify-email"    options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="forgot-password" options={{ headerShown: false, animation: 'slide_from_right' }} />
            <Stack.Screen name="reset-password"  options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="terms"           options={{ headerShown: false, animation: 'slide_from_right' }} />
            <Stack.Screen name="privacy"         options={{ headerShown: false, animation: 'slide_from_right' }} />
            <Stack.Screen name="accessibility"   options={{ headerShown: false, animation: 'slide_from_right' }} />
            <Stack.Screen name="licences"        options={{ headerShown: false, animation: 'slide_from_right' }} />
            <Stack.Screen name="exercise/[id]"   options={{ headerShown: false, gestureEnabled: true, animation: 'slide_from_right' }} />
            <Stack.Screen name="workout"         options={{ headerShown: false, gestureEnabled: true, animation: 'slide_from_right' }} />
            <Stack.Screen name="add-lift"        options={{ headerShown: false, gestureEnabled: true, animation: 'slide_from_right' }} />
            <Stack.Screen name="friends"         options={{ headerShown: false, animation: 'slide_from_right' }} />
            <Stack.Screen name="board"           options={{ headerShown: false, animation: 'slide_from_right' }} />
            <Stack.Screen name="story"           options={{ headerShown: false, animation: 'fade_from_bottom', presentation: 'fullScreenModal' }} />
            <Stack.Screen name="partner/index"   options={{ headerShown: false, animation: 'slide_from_right' }} />
            <Stack.Screen name="partner/summary" options={{ headerShown: false, animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="wrapped"         options={{ headerShown: false, animation: 'fade_from_bottom', presentation: 'fullScreenModal' }} />
          </Stack>
          </UndoToastProvider>

          <AccountGateHost />

          {!splashDone && <SplashIntro onDone={handleSplashDone} />}

          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        </ThemeProvider>
      </WorkoutProvider>
    </AuthProvider>
    </GestureHandlerRootView>
  );
}
