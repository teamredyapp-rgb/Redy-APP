/**
 * Pick a new password, reached from the reset link in the email (the link
 * signs the person in, see app/_layout.tsx). After saving, it returns to sign in.
 */

import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { TextInput } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { AuthPage, Field, FormNotice, PasswordField, StrengthMeter, authErrorMessage } from '@/components/auth';
import { Button } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { haptic } from '@/theme';

const PASS = { colour: 'green', icon: 'key-outline', note: 'Password', name: 'New key', top: 1, left: 74, scale: 0.82 } as const;
/** Where the words start under it. */
const PASS_END = 182;

const REDIRECT_MS = 2200;

function goToSignIn() {
  router.replace('/login');
}

export default function ResetPasswordScreen() {
  const reduceMotion = useReducedMotion();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const cfRef = useRef<ComponentRef<typeof TextInput>>(null);
  const mismatch = confirm.length > 0 && password !== confirm;

  // After saving, move on to sign in by itself (not with Reduce Motion: then the button does it)
  useEffect(() => {
    if (!done || reduceMotion) return;
    const t = setTimeout(goToSignIn, REDIRECT_MS);
    return () => clearTimeout(t);
  }, [done, reduceMotion]);

  async function handleReset() {
    if (loading) return;
    setError('');
    if (password.length < 8) { setError('Your password needs at least 8 characters.'); return; }
    if (password !== confirm) { setError("Passwords don't match. Check them and try again."); return; }
    setLoading(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) { setError(authErrorMessage(err)); return; }
      haptic('success');
      setDone(true);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <AuthPage
        pass={{ ...PASS, icon: 'checkmark', note: 'Saved' }}
        end={PASS_END}
        title="Password saved"
        sub={reduceMotion ? 'Sign in with your new password.' : 'Taking you back to sign in…'}
        footer={<Button label="Go to sign in" onPress={goToSignIn} />}
      />
    );
  }

  return (
    <AuthPage
      pass={PASS}
      end={PASS_END}
      title="Pick a new password"
      lift={90}
      onBack={goToSignIn}
      backLabel="Cancel and go back to sign in"
      footer={(
        <>
          {!!error && <FormNotice message={error} />}
          <Button label="Save password" loading={loading} onPress={handleReset} />
        </>
      )}
    >
      <Field>
        <PasswordField
          label="New password"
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
          label="And again"
          value={confirm}
          onChangeText={t => { setConfirm(t); setError(''); }}
          placeholder="Repeat it"
          textContentType="newPassword"
          autoComplete="new-password"
          returnKeyType="go"
          onSubmitEditing={handleReset}
          error={mismatch ? "Passwords don't match" : undefined}
        />
      </Field>
    </AuthPage>
  );
}
