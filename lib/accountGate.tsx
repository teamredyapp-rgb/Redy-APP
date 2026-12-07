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
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableWithoutFeedback, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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

const COPY: Record<GateReason, { icon: IoniconName; color: string; title: string; body: string }> = {
  workout:  { icon: 'barbell-outline',    color: '#4a90e2', title: 'Save this workout',
              body: "Create a free account to save your sets and track PRs. Your workout stays right here while you sign up." },
  exercise: { icon: 'add-circle-outline', color: '#a78bfa', title: 'Build your exercise library',
              body: 'Create a free account to add custom exercises that stay with you.' },
  checkin:  { icon: 'pulse-outline',      color: '#4a90e2', title: 'Track your recovery',
              body: 'Create a free account to save daily check-ins and unlock your Recovery Score.' },
  weight:   { icon: 'scale-outline',      color: '#3ecf8e', title: 'Track your weight',
              body: 'Create a free account to log your weight and see your trend over time.' },
  food:     { icon: 'nutrition-outline',  color: '#ff9500', title: 'Log your meals',
              body: 'Create a free account to log food and hit your daily targets.' },
  scan:     { icon: 'camera-outline',     color: '#ff9500', title: 'Snap your food',
              body: 'AI food scanning is included with a free account. Search and barcode lookups work without one.' },
  favorite: { icon: 'heart-outline',      color: '#ff3b30', title: 'Save your favorites',
              body: 'Create a free account to keep your favorites in one place.' },
  goal:     { icon: 'trophy-outline',     color: '#ffd60a', title: 'Earn XP',
              body: 'Create a free account to complete daily goals, earn XP and level up.' },
  social:   { icon: 'people-outline',     color: '#ff4f8b', title: 'Train with friends',
              body: 'Create a free account to add friends, Link Up for live partner workouts, and earn bonus XP together.' },
  profile:  { icon: 'person-outline',     color: '#4a90e2', title: "You're exploring as a guest",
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
  const insets = useSafeAreaInsets();
  const [reason,  setReason]  = useState<GateReason | null>(null);
  const [mounted, setMounted] = useState(false);
  const ty = useSharedValue(420);
  const op = useSharedValue(0);

  useEffect(() => {
    openGate = (r) => { setReason(r); setMounted(true); };
    return () => { openGate = null; };
  }, []);

  const visible = reason !== null;

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      ty.value = withSpring(0, { damping: 22, stiffness: 200 });
      op.value = withTiming(1, { duration: 220 });
    } else {
      ty.value = withTiming(420, { duration: 260, easing: Easing.in(Easing.cubic) });
      op.value = withTiming(0, { duration: 240 });
      const t = setTimeout(() => setMounted(false), 280);
      return () => clearTimeout(t);
    }
  }, [visible, mounted]);

  const sheetStyle    = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: op.value }));

  if (!mounted) return null;

  const copy  = COPY[reason ?? 'profile'];
  const close = () => setReason(null);

  // Wait for the sheet to slide away before covering it with the auth screen
  const goTo = (path: '/signup' | '/login') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    close();
    setTimeout(() => router.push(path), 200);
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={close} statusBarTranslucent>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchableWithoutFeedback onPress={close}>
          <Animated.View style={[gS.backdrop, backdropStyle]} />
        </TouchableWithoutFeedback>

        <Animated.View style={[gS.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 20 }, sheetStyle]}>
          <View style={gS.handle} />

          <View style={[gS.iconRing, { borderColor: copy.color + '55', backgroundColor: copy.color + '1f' }]}>
            <Ionicons name={copy.icon} size={30} color={copy.color} />
          </View>

          <Text style={gS.title}>{copy.title}</Text>
          <Text style={gS.body}>{copy.body}</Text>

          <Pressable
            style={({ pressed }) => [gS.primary, pressed && { opacity: 0.85 }]}
            onPress={() => goTo('/signup')}
          >
            <LinearGradient
              colors={['#4a90e2', '#2d6fc4']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <Text style={gS.primaryText}>Create Free Account</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [gS.secondary, pressed && { opacity: 0.75 }]}
            onPress={() => goTo('/login')}
          >
            <Text style={gS.secondaryText}>I already have an account</Text>
          </Pressable>

          <Pressable style={({ pressed }) => [gS.tertiary, pressed && { opacity: 0.6 }]} onPress={close}>
            <Text style={gS.tertiaryText}>Keep exploring</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

const gS = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(4,8,20,0.98)',
    borderTopLeftRadius: 26, borderTopRightRadius: 26,
    borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 24, alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.7, shadowRadius: 28, elevation: 20,
  },
  handle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.15)',
    marginTop: 12, marginBottom: 24,
  },
  iconRing: {
    width: 68, height: 68, borderRadius: 34, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', marginBottom: 18,
  },
  title: { fontSize: 22, fontWeight: '800', color: '#ffffff', textAlign: 'center', marginBottom: 10 },
  body: {
    fontSize: 15, lineHeight: 22, color: 'rgba(255,255,255,0.55)',
    textAlign: 'center', marginBottom: 28, paddingHorizontal: 8,
  },
  primary: {
    alignSelf: 'stretch', height: 54, borderRadius: 16, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center', marginBottom: 12,
  },
  primaryText: { fontSize: 16, fontWeight: '800', color: '#ffffff', letterSpacing: 0.3 },
  secondary: {
    alignSelf: 'stretch', height: 52, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  secondaryText: { fontSize: 15, fontWeight: '700', color: 'rgba(255,255,255,0.85)' },
  tertiary:     { paddingVertical: 16, paddingHorizontal: 24 },
  tertiaryText: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.40)' },
});
