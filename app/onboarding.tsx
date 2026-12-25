/**
 * Setup, right after making an account: four short questions and a summary of
 * the daily targets. Only required answers block Next.
 *
 *   1  About you   first name*, age* (13 to 120), gender
 *   2  Your body   units, current weight*, goal weight, height, body fat
 *   3  Goal        main goal*
 *   4  Activity    activity level*
 *   5  Summary     targets, then Let's train: saves the profile and first weight
 *                  in the background, marks onboarding done, goes home
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteMyAccount, forgetAccountOnDevice } from '@/lib/accountDeletion';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, BackHandler, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useReducedMotion,
  withSpring,
  type EntryExitAnimationFunction,
} from 'react-native-reanimated';

import { KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import {
  AGE_MIN,
  ageIsValid,
  EMPTY_FORM,
  profileFrom,
  weightIsValid,
  type MissingForTargets,
  type OnboardingForm,
} from '@/components/onboarding/form';
import { saveProfileInBackground } from '@/components/onboarding/saveProfile';
import { ActivityStep, AboutStep, BodyStep, GoalStep, type StepProps } from '@/components/onboarding/steps';
import { SummaryStep } from '@/components/onboarding/SummaryStep';
import { Button, IconButton, Meter, Txt } from '@/components/ui';
import { Screen } from '@/components/ui/Screen';
import { useReveal } from '@/components/ui/useReveal';
import { goHome } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { obKeyFor } from '@/lib/onboardingStatus';
import { supabase } from '@/lib/supabase';
import { layout, space, spring } from '@/theme';

const FIRST = 1;
const SUMMARY = 5;

/** Where each answer the targets need is asked. */
const STEP_FOR: Record<MissingForTargets, number> = { age: 1, weight: 2, height: 2, goal: 3, activity: 4 };

// ─── Step transitions ──────────────────────────────────────────────────────────
// The new step slides in from the side it comes from while the old one fades.

const SLIDE = 32;

function enterFrom(dx: number): EntryExitAnimationFunction {
  return () => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateX: dx }] },
      animations: {
        opacity: withSpring(1, spring.smooth),
        transform: [{ translateX: withSpring(0, spring.smooth) }],
      },
    };
  };
}

const ENTER_FORWARD = enterFrom(SLIDE);
const ENTER_BACK = enterFrom(-SLIDE);
const LEAVE: EntryExitAnimationFunction = () => {
  'worklet';
  return { initialValues: { opacity: 1 }, animations: { opacity: withSpring(0, spring.snappy) } };
};

/** Why Next is not available yet, or null when it is. */
function blocker(step: number, form: OnboardingForm): string | null {
  switch (step) {
    case 1:
      if (!form.name.trim()) return 'Add your first name to continue';
      if (!form.age.trim()) return 'Add your age to continue';
      if (!ageIsValid(form.age)) return 'Check your age to continue';
      return null;
    case 2: return weightIsValid(form.currentWeight) ? null : 'Add your current weight to continue';
    case 3: return form.goal ? null : 'Pick a goal to continue';
    case 4: return form.activityLevel ? null : 'Pick an activity level to continue';
    default: return null;
  }
}

/** What is asked in one step. It scrolls when the phone is short or the keyboard is up. */
function StepPage({ atBottom, children }: { atBottom: boolean; children: ReactNode }) {
  const scrolledTo = useRef(0);
  const reveal = useReveal(() => scrolledTo.current);
  return (
    <ScrollView
      {...reveal}
      onScroll={e => { scrolledTo.current = e.nativeEvent.contentOffset.y; }}
      scrollEventThrottle={32}
      contentContainerStyle={[styles.content, atBottom && styles.atBottom]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

// ─── Screen ────────────────────────────────────────────────────────────────────

export default function OnboardingScreen() {
  const { userId } = useAuth();
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(FIRST);
  const [dir, setDir] = useState<1 | -1>(1);
  const [form, setForm] = useState<OnboardingForm>(EMPTY_FORM);
  const [launching, setLaunching] = useState(false);

  const update = (patch: Partial<OnboardingForm>) => setForm(prev => ({ ...prev, ...patch }));
  const stepProps: StepProps = { form, update, setForm };

  const goTo = useCallback((next: number) => {
    Keyboard.dismiss();
    setDir(next > step ? 1 : -1);
    setStep(next);
  }, [step]);

  /** One step back. Before the first question there is only signing out. */
  const goBack = useCallback(() => {
    if (step > FIRST) { goTo(step - 1); return; }
    if (!userId) { router.replace('/welcome'); return; }
    Alert.alert('Finish this later?', 'You will be signed out. Your account is saved, so sign in again to pick up here.', [
      { text: 'Stay', style: 'cancel' },
      // app/_layout.tsx then goes to the welcome screen
      { text: 'Sign out', style: 'destructive', onPress: () => { void supabase.auth.signOut({ scope: 'local' }); } },
    ]);
  }, [step, goTo, userId]);

  // Android's back button does the same as the arrow
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { goBack(); return true; });
    return () => sub.remove();
  }, [goBack]);

  async function launch() {
    if (launching) return;
    setLaunching(true);
    // Never wait on the network here; a failed save is reported and can be retried
    const { profile, weightLbs } = profileFrom(form, userId);
    saveProfileInBackground(profile, userId, weightLbs);
    try {
      if (userId) await AsyncStorage.setItem(obKeyFor(userId), 'true');
    } catch { /* the saved profile also marks onboarding done (lib/onboardingStatus) */ }
    goHome('/(tabs)');
  }

  const blocked = blocker(step, form);
  const typedAge = form.age.trim();
  const underAge = step === 1 && /^\d{1,3}$/.test(typedAge) && Number(typedAge) < AGE_MIN;

  function removeUnderAgeAccount() {
    Alert.alert('Delete this account?', `Redy is for people ${AGE_MIN} and older. This permanently deletes the account you just made.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete account', style: 'destructive',
        onPress: () => {
          deleteMyAccount()
            .then(forgetAccountOnDevice)
            .catch((e: unknown) => Alert.alert("Couldn't delete the account", e instanceof Error ? e.message : 'Try again.'));
        },
      },
    ]);
  }
  const primary =
    step === SUMMARY ? { label: "Let's train", onPress: () => { void launch(); } }
    : { label: 'Next', onPress: () => goTo(step + 1) };

  let body: ReactNode;
  switch (step) {
    case 1: body = <AboutStep {...stepProps} />; break;
    case 2: body = <BodyStep {...stepProps} />; break;
    case 3: body = <GoalStep {...stepProps} />; break;
    case 4: body = <ActivityStep {...stepProps} />; break;
    default: body = <SummaryStep form={form} onFix={missing => goTo(STEP_FOR[missing])} />;
  }

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardDoneBar />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <IconButton icon="chevron-back" label={step > FIRST ? 'Back to the previous step' : 'Leave setup'} onPress={goBack} />
          <View style={styles.fill}>
            <Meter value={step / SUMMARY} segments={SUMMARY} height={7} gap={5} label={`Step ${step} of ${SUMMARY}`} />
          </View>
        </View>

        <View style={styles.fill}>
          <Animated.View
            key={step}
            entering={reduceMotion ? undefined : dir > 0 ? ENTER_FORWARD : ENTER_BACK}
            exiting={reduceMotion ? undefined : LEAVE}
            style={StyleSheet.absoluteFill}
          >
            <StepPage atBottom={step === SUMMARY}>{body}</StepPage>
          </Animated.View>
        </View>

        <View style={styles.footer}>
          {!!blocked && (
            <Txt variant="caption" tone="muted" style={styles.blocked} accessibilityLiveRegion="polite">
              {blocked}
            </Txt>
          )}
          <Button
            label={primary.label}
            onPress={primary.onPress}
            disabled={!!blocked}
            loading={launching}
            haptic={step === SUMMARY ? 'success' : 'light'}
            accessibilityLabel={blocked ? `${primary.label}. ${blocked}` : primary.label}
          />
          {underAge && !!userId && (
            <Button label="Delete this account" variant="danger" size="md" onPress={removeUnderAgeAccount} />
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 2, paddingRight: layout.screenPad, paddingBottom: 16, paddingLeft: 14 },
  content: { flexGrow: 1, paddingHorizontal: layout.screenPad, paddingBottom: space.sm },
  atBottom: { justifyContent: 'flex-end' },
  footer: { paddingHorizontal: layout.dockPad, paddingTop: 10, paddingBottom: space.sm, gap: space.sm },
  blocked: { textAlign: 'center' },
});
