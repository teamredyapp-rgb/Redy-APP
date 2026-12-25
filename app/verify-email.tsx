/**
 * Holding screen after sign-up while the person confirms their email.
 *
 * SUPABASE SETTING NOTE:
 *   Authentication > Settings > "Enable email confirmations"
 *   → Disable for local dev / TestFlight to skip this screen entirely.
 *   → Re-enable before App Store submission so real users must confirm.
 *
 * The "Skip (dev only)" link is only rendered when __DEV__ is true,
 * so it never appears in production builds.
 */

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import {
  AuthPage,
  Field,
  FormNotice,
  InboxPage,
  PasswordField,
  RESEND_COOLDOWN,
  authErrorMessage,
  useCountdown,
  type AuthLink,
} from '@/components/auth';
import { Button } from '@/components/ui';
import { goHome } from '@/lib/accountGate';
import { homeRouteFor } from '@/lib/onboardingStatus';
import { supabase } from '@/lib/supabase';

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

  const notice = error ? <FormNotice key="error" message={error} />
    : resent ? <FormNotice key="resent" tone="accent" message="We sent the email again." />
    : null;

  if (step === 'password') {
    return (
      <AuthPage
        pass={{ note: 'Member', name: 'Almost in', top: 37 }}
        end={258}
        title="Your password"
        sub="Once more, to check that your email is confirmed."
        footer={<>{notice}<Button label="Continue" loading={checking} onPress={handleConfirm} /></>}
        links={[{ label: 'Back', onPress: showCheckStep, accessibilityLabel: 'Back to the email options' }]}
      >
        <Field>
          <PasswordField
            label="Password"
            value={password}
            onChangeText={t => { setPassword(t); setError(''); }}
            placeholder="Your password"
            textContentType="password"
            autoComplete="current-password"
            returnKeyType="go"
            onSubmitEditing={handleConfirm}
            autoFocus
          />
        </Field>
      </AuthPage>
    );
  }

  const links: AuthLink[] = [{ label: 'Use a different account', onPress: () => router.replace('/login') }];
  if (__DEV__) links.push({ label: 'Skip (dev only)', onPress: () => { void navigateAfterAuth(); } });

  return (
    <InboxPage
      email={displayEmail}
      next="Tap it, then come back here."
      notice={notice}
      resend={{ countdown: wait, busy: resending, onPress: handleResend }}
      action={{ label: 'Continue', onPress: showPasswordStep }}
      links={links}
    />
  );
}
