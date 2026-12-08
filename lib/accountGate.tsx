/**
 * accountGate.tsx — Guest browsing.
 *
 * People can explore Redy without an account. Anything that saves data
 * (workouts, food, check-ins, weight, favorites, XP) calls `requireAccount()`
 * first; for a guest it opens a friendly "create a free account" sheet instead.
 *
 *   if (!requireAccount(userId, 'workout')) return;
 *
 * When the call comes from inside another <Modal>, close that modal first and
 * pass `{ afterModal: true }` so the gate opens once it has animated away
 * (iOS can't show two unrelated modals at the same time).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { TextLink } from '@/components/auth/pieces';
import { Button, Txt } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { makeStyles, space, useTheme } from '@/theme';

// ─── Guest mode flag ───────────────────────────────────────────────────────────

const GUEST_KEY = 'redy_guest_browsing';

/** True when this device chose "explore without an account" before. */
export async function isGuestBrowsing(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(GUEST_KEY)) === 'true'; } catch { return false; }
}

/** Leave the sign-in screens and browse the app as a guest. */
export function enterGuestMode() {
  AsyncStorage.setItem(GUEST_KEY, 'true').catch(() => {});
  goHome('/(tabs)');
}

/**
 * Go to the main app (or onboarding). Pops back to the existing tabs screen
 * when a guest opened sign-in from inside the app, so the stack doesn't end up
 * with two copies of the tabs.
 */
export function goHome(route: '/(tabs)' | '/onboarding') {
  if (route === '/(tabs)') router.dismissTo('/(tabs)');
  else router.replace(route);
}

// ─── Reasons ───────────────────────────────────────────────────────────────────

export type GateReason =
  | 'workout' | 'exercise' | 'checkin' | 'weight' | 'food'
  | 'scan' | 'favorite' | 'goal' | 'profile' | 'social';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

// One accent for every reason: each keeps its own icon and words, not its own colour
const COPY: Record<GateReason, { icon: IoniconName; title: string; body: string }> = {
  workout:  { icon: 'barbell-outline', title: 'Save this workout',
              body: "Create a free account to save your sets and track PRs. Your workout stays right here while you sign up." },
  exercise: { icon: 'add-circle-outline', title: 'Build your exercise library',
              body: 'Create a free account to add custom exercises that stay with you.' },
  checkin:  { icon: 'pulse-outline', title: 'Track your recovery',
              body: 'Create a free account to save daily check-ins and unlock your Recovery Score.' },
  weight:   { icon: 'scale-outline', title: 'Track your weight',
              body: 'Create a free account to log your weight and see your trend over time.' },
  food:     { icon: 'nutrition-outline', title: 'Log your meals',
              body: 'Create a free account to log food and hit your daily targets.' },
  scan:     { icon: 'camera-outline', title: 'Snap your food',
              body: 'AI food scanning is included with a free account. Search and barcode lookups work without one.' },
  favorite: { icon: 'heart-outline', title: 'Save your favorites',
              body: 'Create a free account to keep your favorites in one place.' },
  goal:     { icon: 'trophy-outline', title: 'Earn XP',
              body: 'Create a free account to complete daily goals, earn XP and level up.' },
  social:   { icon: 'people-outline', title: 'Train with friends',
              body: 'Create a free account to add friends, Link Up for live partner workouts, and earn bonus XP together.' },
  profile:  { icon: 'person-outline', title: "You're exploring as a guest",
              body: 'Create a free account to save your workouts, meals and progress.' },
};

// ─── Gate trigger ──────────────────────────────────────────────────────────────

const MODAL_CLOSE_MS = 450; // a little longer than the app's sheet and native modal close animations

let openGate: ((reason: GateReason) => void) | null = null;

/**
 * Returns true when the user is signed in. For a guest it shows the
 * "create an account" sheet and returns false.
 */
export function requireAccount(
  userId: string | null | undefined,
  reason: GateReason,
  opts?: { afterModal?: boolean },
): boolean {
  if (userId) return true;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  if (opts?.afterModal) setTimeout(() => openGate?.(reason), MODAL_CLOSE_MS);
  else openGate?.(reason);
  return false;
}

// ─── Gate sheet (mount once, in the root layout) ───────────────────────────────

export function AccountGateHost() {
  const { c } = useTheme();
  const s = useStyles();
  const [reason, setReason] = useState<GateReason | null>(null);
  // The last reason stays on screen while the sheet slides away
  const [shown, setShown] = useState<GateReason>('profile');
  if (reason && reason !== shown) setShown(reason);

  useEffect(() => {
    openGate = (r) => { setReason(r); };
    return () => { openGate = null; };
  }, []);

  const copy  = COPY[shown];
  const close = () => setReason(null);

  // Wait for the sheet to slide away before covering it with the auth screen
  const goTo = (path: '/signup' | '/login') => {
    close();
    setTimeout(() => router.push(path), 200);
  };

  const footer = (
    <View style={s.actions}>
      <Button label="Create free account" haptic="medium" onPress={() => goTo('/signup')} />
      <Button label="I already have an account" variant="secondary" haptic="medium" onPress={() => goTo('/login')} />
      <TextLink label="Keep exploring" tone="text" onPress={close} style={s.keep} />
    </View>
  );

  return (
    <Sheet visible={reason !== null} onClose={close} title="Guest mode" footer={footer}>
      <View style={s.body}>
        <View style={s.icon}>
          <Ionicons name={copy.icon} size={26} color={c.accentFg} />
        </View>
        <Txt variant="title" accessibilityRole="header" style={s.center}>{copy.title}</Txt>
        <Txt variant="body" tone="muted" style={s.center}>{copy.body}</Txt>
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  body: { alignItems: 'center', gap: space.sm, paddingTop: space.sm, paddingBottom: space.md },
  icon: {
    width: 56, height: 56, borderRadius: 28, marginBottom: space.xs,
    backgroundColor: c.panelHi, alignItems: 'center', justifyContent: 'center',
  },
  center: { textAlign: 'center' },
  actions: { gap: space.sm },
  keep: { alignSelf: 'center', paddingHorizontal: space.lg },
}));
