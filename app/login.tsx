/**
 * Sign in with email and password, or have a one-tap sign-in link emailed.
 * New people can create an account or look around as a guest first.
 */

import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  AuthHeading,
  AuthScreen,
  Brand,
  FormNotice,
  MAGIC_REDIRECT,
  PasswordField,
  ResendRow,
  TextLink,
  authErrorMessage,
  fadeIn,
  fadeOut,
  settle,
  useCountdown,
} from '@/components/auth';
import { Button, Txt } from '@/components/ui';
import { TextField } from '@/components/ui/forms';
import { enterGuestMode, goHome } from '@/lib/accountGate';
import { homeRouteFor } from '@/lib/onboardingStatus';
import { lastEmail, rememberEmail } from '@/lib/savedLogin';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme';

type Mode = 'password' | 'link';

export default function LoginScreen() {
  const [mode, setMode] = useState<Mode>('password');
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
    if (!cleanEmail.includes('@')) { setError('Enter a valid email address.'); return; }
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

  function showLinkForm() {
    setMode('link');
    setError('');
    setUnverifiedEmail('');
  }

  function showPasswordForm() {
    setMode('password');
    setLinkSent(false);
    setError('');
  }

  // ── Layout ─────────────────────────────────────────────────────────────────
  const sent = mode === 'link' && linkSent;
  const heading =
    mode === 'password' ? { title: 'Welcome back', body: 'Sign in to continue.' }
    : sent ? {
        title: 'Check your inbox',
        body: <>We sent a sign-in link to <Txt variant="bodyStrong">{cleanEmail}</Txt>. Tap it to sign in.</>,
      }
    : { title: 'Sign in with a link', body: "Enter your email and we'll send a link that signs you in. No password needed." };

  const footer = (
    <>
      {!!error && (
        <FormNotice message={error}>
          {!!unverifiedEmail && (
            <ResendRow
              label="Resend verification email"
              countdown={verifyWait}
              busy={resending}
              onPress={resendVerification}
            />
          )}
        </FormNotice>
      )}
      <Animated.View key={sent ? 'sent' : mode} entering={fadeIn}>
        {mode === 'password' ? (
          <Button label="Sign in" loading={loading} onPress={signIn} />
        ) : sent ? (
          <Button label="Use a different method" variant="secondary" onPress={showPasswordForm} />
        ) : (
          <Button label="Send sign-in link" icon="mail-outline" loading={loading} onPress={sendLink} />
        )}
      </Animated.View>
    </>
  );

  return (
    <AuthScreen footer={footer}>
      <Brand tagline="Your body. Your data. Your score." />

      <View style={s.heading}>
        <AuthHeading title={heading.title} body={heading.body} />
      </View>

      {sent ? (
        <Animated.View entering={fadeIn} style={s.form}>
          <ResendRow hint="Didn't get it?" countdown={linkWait} busy={resending} onPress={resendLink} />
        </Animated.View>
      ) : (
        <Animated.View layout={settle} style={s.form}>
          <TextField
            label="Email"
            value={email}
            onChangeText={t => { setEmail(t); setError(''); setUnverifiedEmail(''); }}
            placeholder="you@example.com"
            textContentType="username"
            autoComplete="email"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType={mode === 'password' ? 'next' : 'send'}
            submitBehavior={mode === 'password' ? 'submit' : 'blurAndSubmit'}
            onSubmitEditing={mode === 'password' ? () => pwRef.current?.focus() : sendLink}
          />
          {mode === 'password' && (
            <Animated.View entering={fadeIn} exiting={fadeOut} layout={settle} style={s.passwordBlock}>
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
              <TextLink label="Forgot password?" onPress={() => router.push('/forgot-password')} style={s.forgot} />
            </Animated.View>
          )}
        </Animated.View>
      )}

      <View style={s.spacer} />

      <Animated.View layout={settle} style={s.more}>
        {mode === 'password' ? (
          <Button label="Email me a sign-in link" icon="mail-outline" variant="outline" haptic="select" onPress={showLinkForm} style={s.linkButton} />
        ) : !sent && (
          <TextLink label="Use my password instead" onPress={showPasswordForm} style={s.start} />
        )}
        <View style={s.inline}>
          <Txt variant="sub" tone="muted">Don&apos;t have an account?</Txt>
          <TextLink label="Sign up" onPress={() => router.replace('/signup')} accessibilityLabel="Sign up for a free account" />
        </View>
        <TextLink label="Explore without an account" tone="text" icon="arrow-forward" onPress={enterGuestMode} style={s.start} />
      </Animated.View>
    </AuthScreen>
  );
}

const s = StyleSheet.create({
  heading: { marginTop: space.xxxl },
  form: { marginTop: space.xl, gap: space.lg },
  passwordBlock: { gap: space.xs },
  forgot: { alignSelf: 'flex-end' },
  spacer: { flex: 1, minHeight: space.xxl },
  more: { gap: space.xs },
  linkButton: { marginBottom: space.sm },
  inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.xs },
  start: { alignSelf: 'flex-start' },
});
