/**
 * Email verification holding screen.
 *
 * SUPABASE SETTING NOTE:
 *   Authentication > Settings > "Enable email confirmations"
 *   → Disable for local dev / TestFlight to skip this screen entirely.
 *   → Re-enable before App Store submission so real users must confirm.
 *
 * The __DEV__ "Skip for now" button below is only visible in development
 * builds (Expo Go / debug). It is stripped from production bundles automatically.
 */

import { AppBackground } from '@/components/AppBackground';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { homeRouteFor } from '@/lib/onboardingStatus';
import { goHome } from '@/lib/accountGate';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const BLUE            = '#4a90e2';
const RESEND_COOLDOWN = 60;
async function navigateAfterAuth() {
  const { data: { session } } = await supabase.auth.getSession();
  goHome(await homeRouteFor(session?.user?.id));
}

export default function VerifyEmailScreen() {
  const { email } = useLocalSearchParams<{ email: string }>();
  const displayEmail = decodeURIComponent(email ?? '');

  // Resend countdown
  const [countdown, setCountdown] = useState(RESEND_COOLDOWN);
  const [resending, setResending] = useState(false);
  const [resent,    setResent]    = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Password confirm flow
  const [showPwInput, setShowPwInput] = useState(false);
  const [password,    setPassword]    = useState('');
  const [showPw,      setShowPw]      = useState(false);
  const [checking,    setChecking]    = useState(false);
  const [error,       setError]       = useState('');

  // ── Countdown ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (countdown <= 0) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setCountdown(c => {
        if (c <= 1) { clearInterval(timerRef.current!); return 0; }
        return c - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [countdown]);

  // ── Auto-advance if user verifies while app is open ───────────────────────
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user?.email_confirmed_at) {
        // Deferred: Supabase calls inside this callback can deadlock its auth lock
        setTimeout(() => { void navigateAfterAuth(); }, 0);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // ── Resend verification email ─────────────────────────────────────────────
  async function handleResend() {
    if (countdown > 0 || resending) return;
    setResending(true);
    setError('');
    try {
      const { error: err } = await supabase.auth.resend({ type: 'signup', email: displayEmail });
      if (err) {
        setError("Couldn't resend the email right now. Please try again in a moment.");
      } else {
        setResent(true);
        setCountdown(RESEND_COOLDOWN);
        setTimeout(() => setResent(false), 3500);
      }
    } finally {
      setResending(false);
    }
  }

  // ── "I already verified it" — confirm via signInWithPassword ──────────────
  //
  // supabase.auth.getUser() won't work here because there is NO active session
  // after a confirmation-required signup. Signing in is the only reliable way
  // to confirm the email was verified (Supabase rejects unverified sign-ins).
  async function handleConfirm() {
    setError('');
    if (!password) { setError('Please enter your password to continue.'); return; }

    setChecking(true);
    try {
      const { data, error: err } = await supabase.auth.signInWithPassword({
        email:    displayEmail,
        password,
      });

      if (err) {
        const msg = err.message.toLowerCase();
        if (msg.includes('email not confirmed') || msg.includes('confirm your email')) {
          setError("Your email isn't verified yet. Check your inbox and tap the confirmation link first, then try again.");
        } else if (msg.includes('invalid') || msg.includes('wrong') || msg.includes('credentials') || msg.includes('password')) {
          setError("Double-check your password and try again.");
        } else {
          setError(err.message);
        }
        return;
      }

      // Sign-in succeeded → email is confirmed, session is now active
      if (data.session) {
        await navigateAfterAuth();
      }
    } finally {
      setChecking(false);
    }
  }

  // ── Dev-only skip ─────────────────────────────────────────────────────────
  async function handleSkip() {
    // __DEV__ is false in production bundles — this branch is never reached in prod.
    await navigateAfterAuth();
  }

  return (
    <View style={s.root}>
      <AppBackground />
      <SafeAreaView style={s.safe}>
        <View style={s.center}>
          {/* Envelope icon */}
          <View style={s.envelopeWrap}>
            <View style={s.envelopeBg}>
              <Ionicons name="mail-outline" size={42} color={BLUE} />
            </View>
            <View style={s.badgeDot}>
              <Ionicons name="ellipse" size={10} color="#ff9500" />
            </View>
          </View>

          <Text style={s.title}>Verify your email</Text>
          <Text style={s.subtitle}>
            We sent a confirmation link to{'\n'}
            <Text style={s.emailHighlight}>{displayEmail}</Text>
          </Text>
          <Text style={s.instruction}>
            Tap the link in the email to activate your account, then come back here.
          </Text>

          {/* ── Main card ─────────────────────────────────────────────── */}
          <View style={s.card}>
            <LinearGradient
              colors={['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.00)']}
              start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFill} pointerEvents="none"
            />

            {/* Feedback banners */}
            {!!error && (
              <View style={s.errorBox}>
                <Ionicons name="alert-circle-outline" size={15} color="#ff6b6b" style={{ marginTop: 1 }} />
                <Text style={s.errorText}>{error}</Text>
              </View>
            )}
            {resent && (
              <View style={s.sentBox}>
                <Ionicons name="checkmark-circle-outline" size={15} color="#3ecf8e" />
                <Text style={s.sentText}>Verification email resent!</Text>
              </View>
            )}

            {/* ── Step 1: "I already verified it" trigger ─────────────── */}
            {!showPwInput ? (
              <Pressable
                style={({ pressed }) => [s.verifiedBtn, pressed && { opacity: 0.85 }]}
                onPress={() => { setError(''); setShowPwInput(true); }}
              >
                <LinearGradient
                  colors={[BLUE, '#3a7bd5']}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
                <Ionicons name="checkmark-done-outline" size={18} color="#ffffff" style={{ marginRight: 8 }} />
                <Text style={s.verifiedBtnText}>I already verified it</Text>
              </Pressable>
            ) : (
              /* ── Step 2: Enter password to confirm ──────────────────── */
              <>
                <View style={s.pwPrompt}>
                  <Ionicons name="lock-closed-outline" size={14} color="rgba(255,255,255,0.40)" />
                  <Text style={s.pwPromptText}>Enter your password to continue</Text>
                </View>

                <View style={s.inputWrap}>
                  <Ionicons name="lock-closed-outline" size={16} color="rgba(255,255,255,0.30)" style={s.inputIcon} />
                  <TextInput
                    style={s.input}
                    value={password}
                    onChangeText={t => { setPassword(t); setError(''); }}
                    placeholder="Your password"
                    placeholderTextColor="rgba(255,255,255,0.22)"
                    secureTextEntry={!showPw}
                    returnKeyType="done"
                    onSubmitEditing={handleConfirm}
                    selectionColor={BLUE}
                    autoFocus
                  />
                  <Pressable onPress={() => setShowPw(v => !v)} style={s.eyeBtn}>
                    <Ionicons
                      name={showPw ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color="rgba(255,255,255,0.30)"
                    />
                  </Pressable>
                </View>

                <Pressable
                  style={({ pressed }) => [s.verifiedBtn, pressed && { opacity: 0.85 }]}
                  onPress={handleConfirm}
                  disabled={checking}
                >
                  <LinearGradient
                    colors={[BLUE, '#3a7bd5']}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                    style={StyleSheet.absoluteFill}
                  />
                  {checking
                    ? <ActivityIndicator color="#ffffff" size="small" />
                    : <Text style={s.verifiedBtnText}>Continue →</Text>
                  }
                </Pressable>

                <Pressable
                  style={({ pressed }) => [s.cancelBtn, pressed && { opacity: 0.6 }]}
                  onPress={() => { setShowPwInput(false); setPassword(''); setError(''); }}
                >
                  <Text style={s.cancelText}>Back</Text>
                </Pressable>
              </>
            )}

            {/* ── Resend row ───────────────────────────────────────────── */}
            {!showPwInput && (
              <View style={s.resendRow}>
                <Text style={s.resendHint}>Didn't get the email? </Text>
                <Pressable
                  onPress={handleResend}
                  disabled={countdown > 0 || resending}
                  style={({ pressed }) => pressed && { opacity: 0.7 }}
                >
                  {resending ? (
                    <ActivityIndicator size="small" color={BLUE} />
                  ) : countdown > 0 ? (
                    <Text style={s.resendDisabled}>Resend in {countdown}s</Text>
                  ) : (
                    <Text style={s.resendActive}>Resend</Text>
                  )}
                </Pressable>
              </View>
            )}
          </View>

          {/* ── Dev-only: skip verification ──────────────────────────────── */}
          {/* __DEV__ is always false in production builds — safe to ship */}
          {__DEV__ && (
            <Pressable
              style={({ pressed }) => [s.devSkip, pressed && { opacity: 0.7 }]}
              onPress={handleSkip}
            >
              <Ionicons name="construct-outline" size={12} color="rgba(255,165,0,0.60)" />
              <Text style={s.devSkipText}>Skip for now (dev only)</Text>
            </Pressable>
          )}

          {/* Use a different account */}
          <Pressable
            style={({ pressed }) => [s.switchBtn, pressed && { opacity: 0.65 }]}
            onPress={() => router.replace('/login')}
          >
            <Text style={s.switchText}>Use a different account</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },

  center: { flex: 1, paddingHorizontal: 24, paddingTop: 60, alignItems: 'center' },

  envelopeWrap: { marginBottom: 24 },
  envelopeBg: {
    width: 88, height: 88, borderRadius: 44,
    backgroundColor: 'rgba(74,144,226,0.14)',
    borderWidth: 1, borderColor: 'rgba(74,144,226,0.28)',
    alignItems: 'center', justifyContent: 'center',
  },
  badgeDot: {
    position: 'absolute', top: 4, right: 4,
    width: 18, height: 18, borderRadius: 9,
    backgroundColor: '#0a0f1e',
    alignItems: 'center', justifyContent: 'center',
  },

  title:          { fontSize: 26, fontWeight: '800', color: '#ffffff', marginBottom: 10, textAlign: 'center' },
  subtitle:       { fontSize: 15, color: 'rgba(255,255,255,0.60)', textAlign: 'center', lineHeight: 22, marginBottom: 8 },
  emailHighlight: { color: '#ffffff', fontWeight: '700' },
  instruction:    { fontSize: 13, color: 'rgba(255,255,255,0.50)', textAlign: 'center', lineHeight: 19, marginBottom: 28 },

  card: {
    width: '100%',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    padding: 20, overflow: 'hidden', gap: 14,
  },

  errorBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: 'rgba(255,107,107,0.12)',
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,107,107,0.28)',
    paddingHorizontal: 14, paddingVertical: 10,
  },
  errorText: { fontSize: 13, color: '#ff6b6b', flex: 1, lineHeight: 18 },

  sentBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(62,207,142,0.10)',
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(62,207,142,0.25)',
    paddingHorizontal: 14, paddingVertical: 10,
  },
  sentText: { fontSize: 13, color: '#3ecf8e', flex: 1 },

  verifiedBtn: {
    flexDirection: 'row',
    borderRadius: 16, paddingVertical: 16,
    alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', minHeight: 52,
    shadowColor: BLUE, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45, shadowRadius: 14,
  },
  verifiedBtnText: { fontSize: 16, fontWeight: '800', color: '#ffffff' },

  // Password input
  pwPrompt:     { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pwPromptText: { fontSize: 13, color: 'rgba(255,255,255,0.60)', fontWeight: '500' },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14, paddingVertical: 13,
  },
  inputIcon: { marginRight: 10 },
  input:     { flex: 1, fontSize: 15, color: '#ffffff', padding: 0 },
  eyeBtn:    { padding: 4, marginLeft: 6 },

  cancelBtn:  { alignItems: 'center', paddingVertical: 2 },
  cancelText: { fontSize: 12, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },

  resendRow:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  resendHint:     { fontSize: 13, color: 'rgba(255,255,255,0.50)' },
  resendActive:   { fontSize: 13, color: BLUE, fontWeight: '700' },
  resendDisabled: { fontSize: 13, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },

  devSkip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    marginTop: 20,
    borderWidth: 1, borderColor: 'rgba(255,165,0,0.25)', borderStyle: 'dashed',
    borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8,
  },
  devSkipText: { fontSize: 11, color: 'rgba(255,165,0,0.55)', fontWeight: '600' },

  switchBtn: { marginTop: 16 },
  switchText: { fontSize: 13, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
});
