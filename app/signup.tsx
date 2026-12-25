/**
 * Create an account: email, password (with a length meter), the password again
 * and age. With email confirmation on, the next stop is the verify-email screen.
 */

import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';

import { AuthPage, Field, FormNotice, PasswordField, StrengthMeter, authErrorMessage } from '@/components/auth';
import { ageError, ageIsValid } from '@/components/onboarding/form';
import { DONE_BAR_ID, KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { Button, Txt } from '@/components/ui';
import { TextField } from '@/components/ui/forms';
import { rememberEmail } from '@/lib/savedLogin';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme';

const PASS = { colour: 'sky', icon: 'add', note: 'New member', name: 'You', top: -1, left: 208, scale: 0.5 } as const;

export default function SignupScreen() {
  const { c } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [age, setAge] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const pwRef = useRef<ComponentRef<typeof TextInput>>(null);
  const cfRef = useRef<ComponentRef<typeof TextInput>>(null);
  const ageRef = useRef<ComponentRef<typeof TextInput>>(null);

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

  const legal = (label: string, path: '/terms' | '/privacy') => (
    <Text accessibilityRole="link" onPress={() => router.push(path)} style={{ color: c.text, textDecorationLine: 'underline' }}>{label}</Text>
  );

  return (
    <>
      <AuthPage
        pass={PASS}
        end={105}
        title="Join Redy"
        size={78}
        footer={(
          <>
            {!!error && <FormNotice message={error} />}
            <Button label="Create account" loading={loading} onPress={signUp} />
          </>
        )}
        links={[{ label: 'I have an account', onPress: () => router.replace('/login') }]}
      >
        <Txt tone="soft" style={s.free}>Free, and it takes 30 seconds.</Txt>
        <Field>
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
        </Field>
        <Field>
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
        </Field>
        <Field>
          <PasswordField
            ref={cfRef}
            label="Password again"
            value={confirm}
            onChangeText={t => { setConfirm(t); setError(''); }}
            placeholder="Repeat your password"
            textContentType="newPassword"
            autoComplete="new-password"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => ageRef.current?.focus()}
            error={mismatch ? "Passwords don't match" : undefined}
          />
        </Field>
        <Field>
          <TextField
            ref={ageRef}
            label="Your age"
            value={age}
            onChangeText={t => { setAge(t); setError(''); }}
            placeholder="Years"
            keyboardType="number-pad"
            inputAccessoryViewID={DONE_BAR_ID}
            maxLength={3}
          />
        </Field>
        <Txt variant="sub" tone="muted" style={s.legal}>
          By signing up you agree to our {legal('Terms of Service', '/terms')} and {legal('Privacy Policy', '/privacy')}.
        </Txt>
      </AuthPage>
      <KeyboardDoneBar />
    </>
  );
}

const s = StyleSheet.create({
  free: { fontSize: 16, lineHeight: 22, marginTop: 6 },
  legal: { lineHeight: 21, marginTop: 12 },
});
