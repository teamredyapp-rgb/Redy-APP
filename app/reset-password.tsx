/**
 * Choose a new password, reached from the reset link in the email (the link
 * signs the person in, see app/_layout.tsx). After saving, it returns to sign in.
 */

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import {
  AuthHeading,
  AuthScreen,
  Brand,
  FormNotice,
  PasswordField,
  StrengthMeter,
  authErrorMessage,
  fadeIn,
  settle,
} from '@/components/auth';
import { Button } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { haptic, space, useTheme } from '@/theme';

const REDIRECT_MS = 2200;

function goToSignIn() {
  router.replace('/login');
}

export default function ResetPasswordScreen() {
  const { c } = useTheme();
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
      <AuthScreen footer={<Button label="Go to sign in" onPress={goToSignIn} />}>
        <Brand />
        <Animated.View entering={fadeIn} style={s.heading} accessibilityLiveRegion="polite">
          <Ionicons name="checkmark-circle-outline" size={32} color={c.accentFg} style={s.doneIcon} />
          <AuthHeading
            title="Password updated"
            body={reduceMotion
              ? "You're all set. Sign in with your new password."
              : "You're all set. Taking you back to sign in…"}
          />
        </Animated.View>
      </AuthScreen>
    );
  }

  const footer = (
    <>
      {!!error && <FormNotice message={error} />}
      <Button label="Update password" loading={loading} onPress={handleReset} />
    </>
  );

  return (
    <AuthScreen onBack={goToSignIn} backLabel="Cancel and go back to sign in" footer={footer}>
      <Brand />

      <View style={s.heading}>
        <AuthHeading title="Choose a new password" body="Make it something you'll remember, at least 8 characters." />
      </View>

      <View style={s.form}>
        <View style={s.passwordBlock}>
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
            autoFocus
          />
          {password.length > 0 && <StrengthMeter password={password} />}
        </View>
        <Animated.View layout={settle}>
          <PasswordField
            ref={cfRef}
            label="Confirm new password"
            value={confirm}
            onChangeText={t => { setConfirm(t); setError(''); }}
            placeholder="Repeat your new password"
            textContentType="newPassword"
            autoComplete="new-password"
            returnKeyType="go"
            onSubmitEditing={handleReset}
            error={mismatch ? "Passwords don't match" : undefined}
          />
        </Animated.View>
      </View>
    </AuthScreen>
  );
}

const s = StyleSheet.create({
  heading: { marginTop: space.xxl },
  doneIcon: { marginBottom: space.md },
  form: { marginTop: space.xl, gap: space.lg },
  passwordBlock: { gap: space.md },
});
