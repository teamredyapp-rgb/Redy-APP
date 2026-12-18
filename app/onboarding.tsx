/**
 * Onboarding: welcome, then four short question steps and a summary of the
 * daily targets. Only required answers block Next; optional fields say so.
 *
 *   0  Welcome     the Redy mark and one line on what it does
 *   1  About you   first name*, age* (13 to 120), gender
 *   2  Your body   units, current weight*, goal weight, height, body fat
 *   3  Goal        main goal*
 *   4  Activity    activity level*
 *   5  Summary     targets, then Launch: saves the profile and first weight
 *                  in the background, marks onboarding done, goes home
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteMyAccount, forgetAccountOnDevice } from '@/lib/accountDeletion';
import { useEffect, useState, type ReactNode } from 'react';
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
import { ActivityStep, AboutStep, BodyStep, GoalStep, WelcomeStep, type StepProps } from '@/components/onboarding/steps';
import { SummaryStep } from '@/components/onboarding/SummaryStep';
import { Button, IconButton, Meter, SectionLabel, Txt } from '@/components/ui';
import { Screen } from '@/components/ui/Screen';
import { goHome } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { obKeyFor } from '@/lib/onboardingStatus';
import { layout, space, spring } from '@/theme';

const SUMMARY = 5;
/** Steps counted in "Step n of N" (everything after the welcome). */
const TOTAL = SUMMARY;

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

// ─── Screen ────────────────────────────────────────────────────────────────────

export default function OnboardingScreen() {
  const { userId } = useAuth();
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [form, setForm] = useState<OnboardingForm>(EMPTY_FORM);
  const [launching, setLaunching] = useState(false);

  const update = (patch: Partial<OnboardingForm>) => setForm(prev => ({ ...prev, ...patch }));
  const stepProps: StepProps = { form, update, setForm };

  function goTo(next: number) {
    Keyboard.dismiss();
    setDir(next > step ? 1 : -1);
    setStep(next);
  }

  // Android's back button walks back through the steps before leaving
  useEffect(() => {
    if (step === 0) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      Keyboard.dismiss();
      setDir(-1);
      setStep(step - 1);
      return true;
    });
    return () => sub.remove();
  }, [step]);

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
    step === 0 ? { label: 'Get started', onPress: () => goTo(1) }
    : step === SUMMARY ? { label: 'Launch Redy', onPress: () => { void launch(); } }
    : { label: 'Next', onPress: () => goTo(step + 1) };

  let body: ReactNode;
  switch (step) {
    case 0: body = <WelcomeStep />; break;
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
        {step > 0 && (
          <View style={styles.header}>
            <IconButton icon="chevron-back" label="Back to the previous step" onPress={() => goTo(step - 1)} />
            <View style={styles.progress}>
              <SectionLabel>Step {step} of {TOTAL}</SectionLabel>
              <Meter value={step / TOTAL} segments={TOTAL} label={`Step ${step} of ${TOTAL}`} />
            </View>
          </View>
        )}

        <View style={styles.fill}>
          <Animated.View
            key={step}
            entering={reduceMotion ? undefined : dir > 0 ? ENTER_FORWARD : ENTER_BACK}
            exiting={reduceMotion ? undefined : LEAVE}
            style={StyleSheet.absoluteFill}
          >
            <ScrollView
              contentContainerStyle={[styles.content, step === 0 && styles.contentCentered]}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              showsVerticalScrollIndicator={false}
            >
              {body}
            </ScrollView>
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
  header: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    paddingLeft: layout.screenPad - space.sm, paddingRight: layout.screenPad, paddingVertical: space.sm,
  },
  progress: { flex: 1, gap: space.sm },
  content: { paddingHorizontal: layout.screenPad, paddingTop: space.lg, paddingBottom: space.xxl },
  contentCentered: { flexGrow: 1 },
  footer: { paddingHorizontal: layout.screenPad, paddingTop: space.sm, paddingBottom: space.md, gap: space.sm },
  blocked: { textAlign: 'center' },
});
