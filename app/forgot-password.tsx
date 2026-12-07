/**
 * Forgot password: email a reset link, then explain what to do with it.
 */

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  AuthHeading,
  AuthScreen,
  Brand,
  FormNotice,
  ResendRow,
  authErrorMessage,
  fadeIn,
  fadeOut,
  useCountdown,
} from '@/components/auth';
import { Button, Txt, type IconName } from '@/components/ui';
import { TextField } from '@/components/ui/forms';
import { supabase } from '@/lib/supabase';
import { makeStyles, space, useTheme } from '@/theme';

const STEPS: { icon: IconName; label: string }[] = [
  { icon: 'mail-outline', label: 'Open the email from Redy' },
  { icon: 'link-outline', label: 'Tap "Reset your password"' },
  { icon: 'lock-open-outline', label: 'Choose a new password' },
];

/** Back to the sign-in screen this one was opened from (or a fresh one). */
function backToSignIn() {
  if (router.canGoBack()) router.back();
  else router.replace('/login');
}

async function sendResetLink(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: 'redy://reset-password' });
  return error;
}

function Steps() {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View accessibilityRole="list">
      {STEPS.map((step, i) => (
        <View key={step.label} style={[s.stepRow, i < STEPS.length - 1 && s.stepDivider]}>
          <Txt variant="numSm" tone="muted" style={s.stepNum}>{i + 1}</Txt>
          <Ionicons name={step.icon} size={22} color={c.accentFg} />
          <Txt variant="body" style={s.stepLabel}>{step.label}</Txt>
        </View>
      ))}
    </View>
  );
}

export default function ForgotPasswordScreen() {
  const s = useStyles();
  const [email, setEmail] = useState('');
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

  const footer = (
    <>
      {!!error && <FormNotice message={error} />}
      <Animated.View key={sent ? 'sent' : 'form'} entering={fadeIn}>
        {sent
          ? <Button label="Back to sign in" onPress={backToSignIn} />
          : <Button label="Send reset link" loading={loading} onPress={handleSend} />}
      </Animated.View>
    </>
  );

  return (
    <AuthScreen onBack={backToSignIn} backLabel="Back to sign in" footer={footer}>
      <Brand />

      <View style={s.heading}>
        {sent ? (
          <AuthHeading
            title="Check your inbox"
            body={<>We sent a reset link to <Txt variant="bodyStrong">{cleanEmail}</Txt>.</>}
          />
        ) : (
          <AuthHeading
            title="Reset your password"
            body="Enter your email and we'll send you a link to reset your password."
          />
        )}
      </View>

      {sent ? (
        <Animated.View key="sent" entering={fadeIn} style={s.body}>
          <Steps />
          <ResendRow hint="Didn't get it?" label="Resend email" countdown={wait} busy={resending} onPress={handleResend} />
        </Animated.View>
      ) : (
        <Animated.View key="form" entering={fadeIn} exiting={fadeOut} style={s.body}>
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
            autoFocus
          />
        </Animated.View>
      )}
    </AuthScreen>
  );
}

const useStyles = makeStyles(c => ({
  heading: { marginTop: space.xxl },
  body: { marginTop: space.xl, gap: space.md },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingVertical: space.sm },
  stepDivider: { borderBottomWidth: 1, borderBottomColor: c.line },
  stepNum: { width: 16 },
  stepLabel: { flex: 1 },
}));
