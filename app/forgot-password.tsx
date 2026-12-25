/** Forgot password: email a reset link, then say what to do with it. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AuthPage, Field, FormNotice, InboxPage, authErrorMessage, useCountdown } from '@/components/auth';
import { Button } from '@/components/ui';
import { TextField } from '@/components/ui/forms';
import { supabase } from '@/lib/supabase';

const PASS = { colour: 'orange', icon: 'lock-closed-outline', note: 'Password', name: '••••••', top: -1, left: 92, scale: 0.82 } as const;

/** Back to the sign-in screen this one was opened from (or a fresh one). */
function backToSignIn() {
  if (router.canGoBack()) router.back();
  else router.replace('/login');
}

async function sendResetLink(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: 'redy://reset-password' });
  return error;
}

export default function ForgotPasswordScreen() {
  // What was already typed on the sign-in screen
  const { email: typed } = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typed ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [wait, startWait] = useCountdown();
  const [resending, setResending] = useState(false);

  const cleanEmail = email.trim().toLowerCase();

  async function handleSend() {
    if (loading) return;
    setError('');
    if (!cleanEmail.includes('@')) { setError('Enter a valid email address.'); return; }
    setLoading(true);
    try {
      const err = await sendResetLink(cleanEmail);
      if (err) { setError(authErrorMessage(err)); return; }
      setSent(true);
      startWait();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (wait > 0 || resending) return;
    setResending(true);
    setError('');
    try {
      const err = await sendResetLink(cleanEmail);
      if (err) setError(authErrorMessage(err));
      else startWait();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setResending(false);
    }
  }

  const notice = !!error && <FormNotice message={error} />;

  if (sent) {
    return (
      <InboxPage
        email={cleanEmail}
        next="Tap it, then pick a new password."
        notice={notice}
        resend={{ countdown: wait, busy: resending, onPress: handleResend }}
        action={{ label: 'Back to sign in', onPress: backToSignIn }}
        links={[{ label: 'Use a different email', onPress: () => { setSent(false); setError(''); } }]}
      />
    );
  }

  return (
    <AuthPage
      pass={PASS}
      end={187}
      title="Reset your password"
      sub="Enter your email and we'll send you a link to pick a new one."
      lift={120}
      onBack={backToSignIn}
      backLabel="Back to sign in"
      footer={<>{notice}<Button label="Send the link" loading={loading} onPress={handleSend} /></>}
    >
      <Field>
        <TextField
          label="Email"
          value={email}
          onChangeText={t => { setEmail(t); setError(''); }}
          placeholder="you@example.com"
          textContentType="emailAddress"
          autoComplete="email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="send"
          onSubmitEditing={handleSend}
        />
      </Field>
    </AuthPage>
  );
}
