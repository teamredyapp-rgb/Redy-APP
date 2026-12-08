/**
 * Holding screen after sign-up while the person confirms their email.
 *
 * SUPABASE SETTING NOTE:
 *   Authentication > Settings > "Enable email confirmations"
 *   → Disable for local dev / TestFlight to skip this screen entirely.
 *   → Re-enable before App Store submission so real users must confirm.
 *
 * The "Skip for now (dev only)" button is only rendered when __DEV__ is true,
 * so it never appears in production builds.
 */

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  AuthHeading,
  AuthScreen,
  Brand,
  FormNotice,
  PasswordField,
  RESEND_COOLDOWN,
  ResendRow,
  TextLink,
  authErrorMessage,
  fadeIn,
  settle,
  useCountdown,
} from '@/components/auth';
import { Button, Txt } from '@/components/ui';
import { goHome } from '@/lib/accountGate';
import { homeRouteFor } from '@/lib/onboardingStatus';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme';

const RESENT_NOTICE_MS = 3500;

async function navigateAfterAuth() {
  const { data: { session } } = await supabase.auth.getSession();
  goHome(await homeRouteFor(session?.user?.id));
}

export default function VerifyEmailScreen() {
  const { email } = useLocalSearchParams<{ email: string }>();
  const displayEmail = decodeURIComponent(email ?? '');

  // The email was just sent, so resending waits a full cooldown first
  const [wait, startWait] = useCountdown(RESEND_COOLDOWN);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  // "I already verified it": confirm by signing in with the password
  const [step, setStep] = useState<'check' | 'password'>('check');
  const [password, setPassword] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!resent) return;
    const t = setTimeout(() => setResent(false), RESENT_NOTICE_MS);
    return () => clearTimeout(t);
  }, [resent]);

  // Move on by itself if the email is confirmed while this screen is open
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user?.email_confirmed_at) {
        // Deferred: Supabase calls inside this callback can deadlock its auth lock
        setTimeout(() => { void navigateAfterAuth(); }, 0);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  async function handleResend() {
    if (wait > 0 || resending) return;
    setResending(true);
    setError('');
    try {
      const { error: err } = await supabase.auth.resend({ type: 'signup', email: displayEmail });
      if (err) {
        setError("Couldn't resend the email right now. Try again in a moment.");
      } else {
        setResent(true);
        startWait();
      }
    } catch {
      setError("Couldn't resend the email right now. Try again in a moment.");
    } finally {
      setResending(false);
    }
  }

  // getUser() can't help here: there is no session after a sign-up that needs
  // confirming. Signing in is the reliable check, since Supabase refuses
  // unconfirmed sign-ins.
  async function handleConfirm() {
    if (checking) return;
    setError('');
    if (!password) { setError('Enter your password to continue.'); return; }

    setChecking(true);
    try {
      const { data, error: err } = await supabase.auth.signInWithPassword({ email: displayEmail, password });
      if (err) {
        const msg = err.message.toLowerCase();
        if (msg.includes('email not confirmed') || msg.includes('confirm your email')) {
          setError("Your email isn't verified yet. Check your inbox and tap the confirmation link first, then try again.");
        } else if (msg.includes('invalid') || msg.includes('wrong') || msg.includes('credentials') || msg.includes('password')) {
          setError('Double-check your password and try again.');
        } else {
          setError(authErrorMessage(err));
        }
        return;
      }
      // Signed in, so the email is confirmed
      if (data.session) await navigateAfterAuth();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setChecking(false);
    }
  }

  function showPasswordStep() {
    setError('');
    setStep('password');
  }

  function showCheckStep() {
    setStep('check');
    setPassword('');
    setError('');
  }

  const footer = (
    <>
      {error ? <FormNotice key="error" message={error} />
        : resent ? <FormNotice key="resent" tone="accent" message="We sent the email again." />
        : null}
      <Animated.View key={step} entering={fadeIn}>
        {step === 'check'
          ? <Button label="I already verified it" icon="checkmark-done-outline" onPress={showPasswordStep} />
          : <Button label="Continue" loading={checking} onPress={handleConfirm} />}
      </Animated.View>
    </>
  );

  return (
    <AuthScreen footer={footer}>
      <Brand />

      <View style={s.heading}>
        <AuthHeading
          title="Verify your email"
          body={<>We sent a confirmation link to <Txt variant="bodyStrong">{displayEmail}</Txt>. Tap the link in the email to activate your account, then come back here.</>}
        />
      </View>

      <Animated.View key={step} entering={fadeIn} layout={settle} style={s.step}>
        {step === 'check' ? (
          <ResendRow hint="Didn't get the email?" countdown={wait} busy={resending} onPress={handleResend} />
        ) : (
          <>
            <PasswordField
              label="Password"
              value={password}
              onChangeText={t => { setPassword(t); setError(''); }}
              placeholder="Enter your password to continue"
              textContentType="password"
              autoComplete="current-password"
              returnKeyType="go"
              onSubmitEditing={handleConfirm}
              autoFocus
            />
            <TextLink label="Back" onPress={showCheckStep} accessibilityLabel="Back to the resend options" style={s.start} />
          </>
        )}
      </Animated.View>

      <View style={s.spacer} />

      <View style={s.more}>
        {__DEV__ && (
          <Button
            label="Skip for now (dev only)"
            icon="construct-outline"
            variant="outline"
            size="md"
            haptic="select"
            onPress={() => { void navigateAfterAuth(); }}
            style={s.start}
          />
        )}
        <TextLink label="Use a different account" tone="text" onPress={() => router.replace('/login')} style={s.start} />
      </View>
    </AuthScreen>
  );
}

const s = StyleSheet.create({
  heading: { marginTop: space.xxxl },
  step: { marginTop: space.xl, gap: space.sm },
  spacer: { flex: 1, minHeight: space.xxl },
  more: { gap: space.sm },
  start: { alignSelf: 'flex-start' },
});
