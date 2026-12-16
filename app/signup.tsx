/**
 * Create an account: email, password (with a length meter) and confirmation.
 * With email confirmation on, the next stop is the verify-email screen.
 */

import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  AuthHeading,
  AuthScreen,
  Brand,
  FormNotice,
  PasswordField,
  StrengthMeter,
  TextLink,
  authErrorMessage,
  settle,
} from '@/components/auth';
import { Button, Txt } from '@/components/ui';
import { TextField } from '@/components/ui/forms';
import { ageError, ageIsValid } from '@/components/onboarding/form';
import { enterGuestMode } from '@/lib/accountGate';
import { rememberEmail } from '@/lib/savedLogin';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme';

export default function SignupScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [age, setAge] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const pwRef = useRef<ComponentRef<typeof TextInput>>(null);
  const cfRef = useRef<ComponentRef<typeof TextInput>>(null);

  const mismatch = confirm.length > 0 && password !== confirm;

  function validate(): string | null {
    if (!email.trim().toLowerCase().includes('@')) return 'Enter a valid email address.';
    if (password.length < 8) return 'Your password needs at least 8 characters.';
    if (password !== confirm) return "Passwords don't match.";
    // Checked before the account is created, so nobody under age is left with one
    if (!age.trim()) return 'Enter your age.';
    if (!ageIsValid(age)) return `${ageError(age)}.`;
    return null;
  }

  async function signUp() {
    if (loading) return;
    setError('');
    const problem = validate();
    if (problem) { setError(problem); return; }

    const cleanEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      const { data, error: err } = await supabase.auth.signUp({ email: cleanEmail, password });
      if (err) {
        setError(
          err.message.toLowerCase().includes('already registered')
            ? 'An account with that email already exists. Try signing in instead.'
            : authErrorMessage(err),
        );
        return;
      }
      rememberEmail(email);
      if (data.session) {
        // Email confirmation is off: the account is ready and signed in
        router.replace('/onboarding');
      } else {
        router.replace(`/verify-email?email=${encodeURIComponent(cleanEmail)}`);
      }
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  const footer = (
    <>
      {!!error && <FormNotice message={error} />}
      <Button label="Create account" loading={loading} onPress={signUp} />
    </>
  );

  return (
    <AuthScreen footer={footer}>
      <Brand tagline="Start your journey today" />

      <View style={s.heading}>
        <AuthHeading title="Create your account" body="It's free and takes 30 seconds." />
      </View>

      <View style={s.form}>
        <TextField
          label="Email"
          value={email}
          onChangeText={t => { setEmail(t); setError(''); }}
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
        <View style={s.passwordBlock}>
          <PasswordField
            ref={pwRef}
            label="Password"
            value={password}
            onChangeText={t => { setPassword(t); setError(''); }}
            placeholder="At least 8 characters"
            textContentType="newPassword"
            autoComplete="new-password"
            passwordRules="minlength: 8;"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => cfRef.current?.focus()}
          />
          {password.length > 0 && <StrengthMeter password={password} />}
        </View>
        <Animated.View layout={settle}>
          <PasswordField
            ref={cfRef}
            label="Confirm password"
            value={confirm}
            onChangeText={t => { setConfirm(t); setError(''); }}
            placeholder="Repeat your password"
            textContentType="newPassword"
            autoComplete="new-password"
            returnKeyType="go"
            onSubmitEditing={signUp}
            error={mismatch ? "Passwords don't match" : undefined}
          />
        </Animated.View>
        <Animated.View layout={settle}>
          <TextField
            label="Your age"
            value={age}
            onChangeText={t => { setAge(t); setError(''); }}
            keyboardType="number-pad"
            maxLength={3}
          />
        </Animated.View>
        <Animated.View layout={settle}>
          <Txt variant="caption" tone="muted">
            By signing up you agree to our{' '}
            <Txt
              variant="caption" tone="accent" accessibilityRole="link"
              style={s.legalLink} onPress={() => router.push('/terms')}
            >Terms of Service</Txt>
            {' '}and{' '}
            <Txt
              variant="caption" tone="accent" accessibilityRole="link"
              style={s.legalLink} onPress={() => router.push('/privacy')}
            >Privacy Policy</Txt>.
          </Txt>
        </Animated.View>
      </View>

      <View style={s.spacer} />

      <View style={s.more}>
        <View style={s.inline}>
          <Txt variant="sub" tone="muted">Already have an account?</Txt>
          <TextLink label="Sign in" onPress={() => router.replace('/login')} />
        </View>
        <TextLink label="Explore without an account" tone="text" icon="arrow-forward" onPress={enterGuestMode} style={s.start} />
      </View>
    </AuthScreen>
  );
}

const s = StyleSheet.create({
  heading: { marginTop: space.xxxl },
  form: { marginTop: space.xl, gap: space.lg },
  passwordBlock: { gap: space.md },
  spacer: { flex: 1, minHeight: space.xxl },
  more: { gap: space.xs },
  inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.xs },
  start: { alignSelf: 'flex-start' },
  legalLink: { textDecorationLine: 'underline' },
});
