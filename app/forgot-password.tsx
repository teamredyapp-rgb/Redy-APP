import { AppBackground } from '@/components/AppBackground';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const BLUE  = '#4a90e2';
const GREEN = '#3ecf8e';
const RESEND_COOLDOWN = 60;

export default function ForgotPasswordScreen() {
  const [email,     setEmail]     = useState('');
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');
  const [sent,      setSent]      = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [resending, setResending] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function startCountdown() {
    setCountdown(RESEND_COOLDOWN);
  }

  useEffect(() => {
    if (countdown <= 0) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setCountdown(c => {
        if (c <= 1) {
          clearInterval(timerRef.current!);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [countdown]);

  async function sendLink(emailAddr: string) {
    const { error: err } = await supabase.auth.resetPasswordForEmail(
      emailAddr.trim().toLowerCase(),
      { redirectTo: 'redy://reset-password' },
    );
    return err?.message ?? null;
  }

  async function handleSend() {
    setError('');
    const e = email.trim().toLowerCase();
    if (!e.includes('@')) { setError('Please enter a valid email address.'); return; }
    setLoading(true);
    try {
      const errMsg = await sendLink(e);
      if (errMsg) { setError(errMsg); return; }
      setSent(true);
      startCountdown();
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (countdown > 0 || resending) return;
    setResending(true);
    try {
      await sendLink(email);
      startCountdown();
    } finally {
      setResending(false);
    }
  }

  return (
    <View style={s.root}>
      <AppBackground />
      <SafeAreaView style={s.safe}>
        <KeyboardAvoidingView
          style={s.kav}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {/* Back button */}
          <Pressable
            style={({ pressed }) => [s.backBtn, pressed && { opacity: 0.65 }]}
            onPress={() => router.back()}
          >
            <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.60)" />
            <Text style={s.backText}>Back</Text>
          </Pressable>

          <View style={s.center}>
            {sent ? (
              /* ── Success state ─────────────────────────────────────── */
              <>
                {/* Icon */}
                <View style={[s.iconWrap, s.iconWrapGreen]}>
                  <Ionicons name="mail-unread-outline" size={32} color={GREEN} />
                </View>

                <Text style={s.title}>Check your inbox</Text>
                <Text style={s.subtitle}>
                  We sent a reset link to{'\n'}
                  <Text style={s.emailHighlight}>{email.trim().toLowerCase()}</Text>
                </Text>

                <View style={s.successCard}>
                  <LinearGradient
                    colors={['rgba(62,207,142,0.10)', 'rgba(0,0,0,0.00)']}
                    start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                    style={StyleSheet.absoluteFill} pointerEvents="none"
                  />

                  {/* Instruction steps */}
                  {[
                    { icon: 'mail-outline',             label: 'Open the email from Redy' },
                    { icon: 'finger-print-outline',     label: 'Tap "Reset your password"' },
                    { icon: 'lock-open-outline',        label: 'Choose a new password' },
                  ].map((step, i) => (
                    <View key={i} style={s.step}>
                      <View style={s.stepNum}>
                        <Text style={s.stepNumText}>{i + 1}</Text>
                      </View>
                      <Ionicons name={step.icon as any} size={16} color="rgba(255,255,255,0.45)" style={s.stepIcon} />
                      <Text style={s.stepLabel}>{step.label}</Text>
                    </View>
                  ))}

                  {/* Resend */}
                  <View style={s.resendRow}>
                    <Text style={s.resendHint}>Didn't get it? </Text>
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
                        <Text style={s.resendActive}>Resend Email</Text>
                      )}
                    </Pressable>
                  </View>
                </View>

                <Pressable
                  style={({ pressed }) => [s.backToLogin, pressed && { opacity: 0.72 }]}
                  onPress={() => router.replace('/login')}
                >
                  <Text style={s.backToLoginText}>Back to Sign In</Text>
                </Pressable>
              </>
            ) : (
              /* ── Send form ─────────────────────────────────────────── */
              <>
                <View style={s.iconWrap}>
                  <Ionicons name="key-outline" size={32} color={BLUE} />
                </View>

                <Text style={s.title}>Reset Password</Text>
                <Text style={s.subtitle}>
                  Enter your email and we'll send a link to reset your password.
                </Text>

                <View style={s.card}>
                  <LinearGradient
                    colors={['rgba(255,255,255,0.06)', 'rgba(0,0,0,0.00)']}
                    start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                    style={StyleSheet.absoluteFill} pointerEvents="none"
                  />

                  {!!error && (
                    <View style={s.errorBox}>
                      <Ionicons name="alert-circle-outline" size={15} color="#ff6b6b" />
                      <Text style={s.errorText}>{error}</Text>
                    </View>
                  )}

                  <View style={s.inputGroup}>
                    <Text style={s.inputLabel}>EMAIL ADDRESS</Text>
                    <View style={s.inputWrap}>
                      <Ionicons name="mail-outline" size={16} color="rgba(255,255,255,0.30)" style={s.inputIcon} />
                      <TextInput
                        style={s.input}
                        value={email}
                        onChangeText={t => { setEmail(t); setError(''); }}
                        placeholder="you@example.com"
                        placeholderTextColor="rgba(255,255,255,0.22)"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="send"
                        onSubmitEditing={handleSend}
                        selectionColor={BLUE}
                        autoFocus
                      />
                    </View>
                  </View>

                  <Pressable
                    style={({ pressed }) => [s.sendBtn, pressed && { opacity: 0.85 }]}
                    onPress={handleSend}
                    disabled={loading}
                  >
                    <LinearGradient
                      colors={[BLUE, '#3a7bd5']}
                      start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                      style={StyleSheet.absoluteFill}
                    />
                    {loading
                      ? <ActivityIndicator color="#ffffff" size="small" />
                      : <Text style={s.sendBtnText}>Send Reset Link</Text>
                    }
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  kav:  { flex: 1 },

  backBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 16, paddingVertical: 12,
  },
  backText: { fontSize: 16, color: 'rgba(255,255,255,0.55)', fontWeight: '600' },

  center: { flex: 1, paddingHorizontal: 24, paddingTop: 24, alignItems: 'center' },

  iconWrap: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: 'rgba(74,144,226,0.14)',
    borderWidth: 1, borderColor: 'rgba(74,144,226,0.30)',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 20,
  },
  iconWrapGreen: {
    backgroundColor: 'rgba(62,207,142,0.12)',
    borderColor: 'rgba(62,207,142,0.30)',
  },

  title:          { fontSize: 24, fontWeight: '800', color: '#ffffff', marginBottom: 10, textAlign: 'center' },
  subtitle:       { fontSize: 14, color: 'rgba(255,255,255,0.60)', textAlign: 'center', lineHeight: 22, marginBottom: 28 },
  emailHighlight: { color: '#ffffff', fontWeight: '700' },

  // ── Success card ──────────────────────────────────────────────────────────
  successCard: {
    width: '100%',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 24, borderWidth: 1, borderColor: 'rgba(62,207,142,0.20)',
    padding: 24, overflow: 'hidden', gap: 14,
  },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepNum: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
  },
  stepNumText: { fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.55)' },
  stepIcon:    { width: 20, textAlign: 'center' },
  stepLabel:   { fontSize: 14, color: 'rgba(255,255,255,0.65)', flex: 1, lineHeight: 20 },

  resendRow:     { flexDirection: 'row', alignItems: 'center', paddingTop: 4, marginTop: 4, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)' },
  resendHint:    { fontSize: 13, color: 'rgba(255,255,255,0.50)' },
  resendActive:  { fontSize: 13, color: BLUE, fontWeight: '700' },
  resendDisabled:{ fontSize: 13, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },

  backToLogin: {
    marginTop: 20,
    backgroundColor: 'rgba(74,144,226,0.12)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(74,144,226,0.28)',
    paddingHorizontal: 28, paddingVertical: 13,
  },
  backToLoginText: { fontSize: 14, fontWeight: '700', color: BLUE },

  // ── Send form card ────────────────────────────────────────────────────────
  card: {
    width: '100%',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    padding: 24, overflow: 'hidden',
  },

  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(255,107,107,0.12)',
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,107,107,0.30)',
    paddingHorizontal: 14, paddingVertical: 10, marginBottom: 16,
  },
  errorText: { fontSize: 13, color: '#ff6b6b', flex: 1, lineHeight: 18 },

  inputGroup: { marginBottom: 20 },
  inputLabel: {
    fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)',
    letterSpacing: 1.4, marginBottom: 8,
  },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14, paddingVertical: 13,
  },
  inputIcon: { marginRight: 10 },
  input:     { flex: 1, minWidth: 0, fontSize: 15, color: '#ffffff', padding: 0 },

  sendBtn: {
    borderRadius: 16, paddingVertical: 16,
    alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', minHeight: 52,
    shadowColor: BLUE, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.50, shadowRadius: 16,
  },
  sendBtnText: { fontSize: 16, fontWeight: '800', color: '#ffffff' },
});
