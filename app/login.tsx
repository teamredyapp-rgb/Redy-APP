/**
 * Sign in with email and password, or have a one-tap sign-in link emailed.
 * New people can make an account or look around as a guest first.
 */

import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import {
  AuthPage,
  Field,
  FormNotice,
  InboxPage,
  MAGIC_REDIRECT,
  PasswordField,
  ResendRow,
  TextLink,
  authErrorMessage,
  useCountdown,
} from '@/components/auth';
import { Button } from '@/components/ui';
import { TextField } from '@/components/ui/forms';
import { enterGuestMode, goHome } from '@/lib/accountGate';
import { homeRouteFor } from '@/lib/onboardingStatus';
import { lastEmail, rememberEmail } from '@/lib/savedLogin';
import { supabase } from '@/lib/supabase';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resending, setResending] = useState(false);

  // Signed up but never confirmed: offer to resend the confirmation email
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [verifyWait, startVerifyWait] = useCountdown();

  // One-tap sign-in link
  const [linkSent, setLinkSent] = useState(false);
  const [linkWait, startLinkWait] = useCountdown();

  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const pwRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Pre-fill the last email used on this phone (the password comes from the system's autofill)
  useEffect(() => {
    lastEmail().then(saved => { if (saved) setEmail(prev => prev || saved); });
  }, []);

  const cleanEmail = email.trim().toLowerCase();

  // ── Sign in with password ──────────────────────────────────────────────────
  async function signIn() {
    if (loading) return;
    setError('');
    setUnverifiedEmail('');
    if (!cleanEmail || !password) { setError('Enter your email and password.'); return; }
    setLoading(true);
    try {
      const { data, error: err } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (err) {
        const msg = err.message.toLowerCase();
        if (msg.includes('invalid') || msg.includes('wrong') || msg.includes('credentials')) {
          setError("That email or password doesn't look right. Want to try again?");
        } else if (msg.includes('email not confirmed') || msg.includes('confirm your email')) {
          setUnverifiedEmail(cleanEmail);
          setError("You haven't verified your email yet. Check your inbox for the confirmation link.");
          startVerifyWait(0);
        } else {
          setError(authErrorMessage(err));
        }
        return;
      }
      // Some Supabase settings allow signing in before the email is confirmed
      if (data.user && !data.user.email_confirmed_at) {
        setUnverifiedEmail(cleanEmail);
        setError('One more step: verify your email before signing in.');
        await supabase.auth.signOut();
      } else if (data.user) {
        rememberEmail(cleanEmail);
        goHome(await homeRouteFor(data.user.id));
      }
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function resendVerification() {
    if (verifyWait > 0 || resending) return;
    setResending(true);
    try {
      await supabase.auth.resend({ type: 'signup', email: unverifiedEmail });
      startVerifyWait();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setResending(false);
    }
  }

  // ── Sign-in link ───────────────────────────────────────────────────────────
  async function sendLink() {
    if (loading) return;
    setError('');
    setUnverifiedEmail('');
    if (!cleanEmail.includes('@')) {
      setError("Type your email first. We'll send a link that signs you in, no password needed.");
      emailRef.current?.focus();
      return;
    }
    setLoading(true);
    try {
      const { error: err } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { emailRedirectTo: MAGIC_REDIRECT, shouldCreateUser: false },
      });
      if (err) { setError(authErrorMessage(err)); return; }
      setLinkSent(true);
      startLinkWait();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function resendLink() {
    if (linkWait > 0 || resending) return;
    setResending(true);
    try {
      await supabase.auth.signInWithOtp({ email: cleanEmail, options: { emailRedirectTo: MAGIC_REDIRECT, shouldCreateUser: false } });
      startLinkWait();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setResending(false);
    }
  }

  // ── Layout ─────────────────────────────────────────────────────────────────
  if (linkSent) {
    return (
      <InboxPage
        email={cleanEmail}
        next="Tap it to sign in."
        notice={!!error && <FormNotice message={error} />}
        resend={{ countdown: linkWait, busy: resending, onPress: resendLink }}
        action={{ label: 'Use my password', onPress: () => { setLinkSent(false); setError(''); } }}
      />
    );
  }

  const footer = (
    <>
      {!!error && (
        <FormNotice message={error}>
          {!!unverifiedEmail && (
            <ResendRow label="Send the email again" countdown={verifyWait} busy={resending} onPress={resendVerification} />
          )}
        </FormNotice>
      )}
      <Button label="Sign in" loading={loading} onPress={signIn} />
    </>
  );

  return (
    <AuthPage
      pass={{ note: 'Member', name: 'Good to see you', top: 25 }}
      end={236}
      title="Welcome back"
      footer={footer}
      links={[
        { label: 'Make an account', onPress: () => router.replace('/signup') },
        { label: 'Look around first', onPress: enterGuestMode, accessibilityLabel: 'Look around first, without an account' },
      ]}
    >
      <Field>
        <TextField
          ref={emailRef}
          label="Email"
          value={email}
          onChangeText={t => { setEmail(t); setError(''); setUnverifiedEmail(''); }}
          placeholder="you@example.com"
          textContentType="username"
          autoComplete="email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => pwRef.current?.focus()}
        />
      </Field>
      <Field>
        <PasswordField
          ref={pwRef}
          label="Password"
          value={password}
          onChangeText={t => { setPassword(t); setError(''); }}
          placeholder="Your password"
          textContentType="password"
          autoComplete="current-password"
          returnKeyType="go"
          onSubmitEditing={signIn}
        />
      </Field>
      <View style={s.links}>
        <TextLink label="Forgot password?" onPress={() => router.push({ pathname: '/forgot-password', params: { email: cleanEmail } })} />
        <TextLink label="Email me a link" accessibilityLabel="Email me a link to sign in" onPress={sendLink} />
      </View>
    </AuthPage>
  );
}

const s = StyleSheet.create({
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
});
