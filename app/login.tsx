import { lastEmail, rememberEmail } from '@/lib/savedLogin';
import { AppBackground } from '@/components/AppBackground';
import { BreathingOrb } from '@/components/BreathingOrb';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { homeRouteFor } from '@/lib/onboardingStatus';
import { enterGuestMode, goHome } from '@/lib/accountGate';
import { router } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const BLUE           = '#4a90e2';
const RESEND_COOLDOWN = 60;

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const [email,    setEmail]    = useState('');

  // Pre-fill the last email used on this phone (password comes from iOS autofill)
  useEffect(() => {
    lastEmail().then(saved => { if (saved) setEmail(prev => prev || saved); });
  }, []);
  const [password, setPassword] = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const [showPw,   setShowPw]   = useState(false);

  // Unverified email state
  const [unverifiedEmail,  setUnverifiedEmail]  = useState('');
  const [resendingVerify,  setResendingVerify]  = useState(false);
  const [verifyCountdown,  setVerifyCountdown]  = useState(0);
  const verifyTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Magic link section
  const [magicOpen,      setMagicOpen]      = useState(false);
  const [magicEmail,     setMagicEmail]     = useState('');
  const [magicLoading,   setMagicLoading]   = useState(false);
  const [magicSent,      setMagicSent]      = useState(false);
  const [magicError,     setMagicError]     = useState('');
  const [magicCountdown, setMagicCountdown] = useState(0);
  const magicTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const pwRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Verify countdown ticker
  useEffect(() => {
    if (verifyCountdown <= 0) { if (verifyTimerRef.current) clearInterval(verifyTimerRef.current); return; }
    verifyTimerRef.current = setInterval(() => {
      setVerifyCountdown(c => { if (c <= 1) { clearInterval(verifyTimerRef.current!); return 0; } return c - 1; });
    }, 1000);
    return () => { if (verifyTimerRef.current) clearInterval(verifyTimerRef.current); };
  }, [verifyCountdown]);

  // Magic countdown ticker
  useEffect(() => {
    if (magicCountdown <= 0) { if (magicTimerRef.current) clearInterval(magicTimerRef.current); return; }
    magicTimerRef.current = setInterval(() => {
      setMagicCountdown(c => { if (c <= 1) { clearInterval(magicTimerRef.current!); return 0; } return c - 1; });
    }, 1000);
    return () => { if (magicTimerRef.current) clearInterval(magicTimerRef.current); };
  }, [magicCountdown]);

  // ── Sign in with password ──────────────────────────────────────────────────
  async function handleSignIn() {
    setError('');
    setUnverifiedEmail('');
    const e = email.trim().toLowerCase();
    if (!e || !password) { setError('Please enter your email and password.'); return; }
    setLoading(true);
    try {
      const { data, error: err } = await supabase.auth.signInWithPassword({ email: e, password });
      if (err) {
        const msg = err.message.toLowerCase();
        if (msg.includes('invalid') || msg.includes('wrong') || msg.includes('credentials')) {
          setError("That email or password doesn't look right. Want to try again?");
        } else if (msg.includes('email not confirmed') || msg.includes('confirm your email')) {
          setUnverifiedEmail(e);
          setError("You haven't verified your email yet. Check your inbox for the confirmation link.");
          setVerifyCountdown(0);
        } else {
          setError(err.message);
        }
        return;
      }
      // Check if email confirmed (some Supabase configs allow sign-in without confirmation)
      if (data.user && !data.user.email_confirmed_at) {
        setUnverifiedEmail(e);
        setError("Just one more step — please verify your email before signing in.");
        await supabase.auth.signOut();
      }
      else if (data.user) {
        rememberEmail(e);
        goHome(await homeRouteFor(data.user.id));
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleResendVerification() {
    if (verifyCountdown > 0 || resendingVerify) return;
    setResendingVerify(true);
    try {
      await supabase.auth.resend({ type: 'signup', email: unverifiedEmail });
      setVerifyCountdown(RESEND_COOLDOWN);
    } finally {
      setResendingVerify(false);
    }
  }

  // ── Magic link ────────────────────────────────────────────────────────────
  async function handleMagicLink() {
    setMagicError('');
    const e = magicEmail.trim().toLowerCase();
    if (!e.includes('@')) { setMagicError('Please enter a valid email address.'); return; }
    setMagicLoading(true);
    try {
      const { error: err } = await supabase.auth.signInWithOtp({
        email: e,
        options: { emailRedirectTo: 'redy://magic' },
      });
      if (err) { setMagicError(err.message); return; }
      setMagicSent(true);
      setMagicCountdown(RESEND_COOLDOWN);
    } finally {
      setMagicLoading(false);
    }
  }

  async function handleMagicResend() {
    if (magicCountdown > 0 || magicLoading) return;
    setMagicLoading(true);
    try {
      await supabase.auth.signInWithOtp({
        email: magicEmail.trim().toLowerCase(),
        options: { emailRedirectTo: 'redy://magic' },
      });
      setMagicCountdown(RESEND_COOLDOWN);
    } finally {
      setMagicLoading(false);
    }
  }

  return (
    <View style={s.root}>
      <AppBackground />
      <SafeAreaView style={s.safe}>
        {/* First-timers can look around before signing up */}
        <Pressable
          style={({ pressed }) => [s.skipBtn, { top: insets.top + 10 }, pressed && { opacity: 0.6 }]}
          onPress={enterGuestMode}
          hitSlop={10}
          accessibilityLabel="Explore without an account"
        >
          <Text style={s.skipText}>Explore</Text>
          <Ionicons name="arrow-forward" size={13} color="rgba(255,255,255,0.75)" />
        </Pressable>
        <KeyboardAvoidingView
          style={s.kav}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <ScrollView
            contentContainerStyle={s.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Orb + logo */}
            <View style={s.top}>
              <BreathingOrb color={BLUE} size={56} />
              <Text style={s.logo}>Redy</Text>
              <Text style={s.tagline}>Your body. Your data. Your score.</Text>
            </View>

            {/* ── Password login card ──────────────────────────────────── */}
            <View style={s.card}>
              <LinearGradient
                colors={['rgba(255,255,255,0.06)', 'rgba(0,0,0,0.00)']}
                start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill} pointerEvents="none"
              />

              <Text style={s.cardTitle}>Welcome back</Text>
              <Text style={s.cardSubtitle}>Sign in to continue</Text>

              {/* Error */}
              {!!error && (
                <View style={s.errorBox}>
                  <Ionicons name="alert-circle-outline" size={15} color="#ff6b6b" />
                  <View style={{ flex: 1, gap: 8 }}>
                    <Text style={s.errorText}>{error}</Text>
                    {!!unverifiedEmail && (
                      <Pressable
                        onPress={handleResendVerification}
                        disabled={verifyCountdown > 0 || resendingVerify}
                        style={({ pressed }) => pressed && { opacity: 0.7 }}
                      >
                        {resendingVerify ? (
                          <ActivityIndicator size="small" color={BLUE} />
                        ) : verifyCountdown > 0 ? (
                          <Text style={s.resendDisabled}>Resend verification email in {verifyCountdown}s</Text>
                        ) : (
                          <Text style={s.resendActive}>Resend verification email →</Text>
                        )}
                      </Pressable>
                    )}
                  </View>
                </View>
              )}

              {/* Email */}
              <View style={s.inputGroup}>
                <Text style={s.inputLabel}>EMAIL</Text>
                <View style={s.inputWrap}>
                  <Ionicons name="mail-outline" size={16} color="rgba(255,255,255,0.30)" style={s.inputIcon} />
                  <TextInput
                    style={s.input}
                    value={email}
                    onChangeText={t => { setEmail(t); setError(''); setUnverifiedEmail(''); }}
                    placeholder="you@example.com"
                    placeholderTextColor="rgba(255,255,255,0.22)"
                    textContentType="username"
                    autoComplete="email"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={() => pwRef.current?.focus()}
                    selectionColor={BLUE}
                  />
                </View>
              </View>

              {/* Password */}
              <View style={s.inputGroup}>
                <Text style={s.inputLabel}>PASSWORD</Text>
                <View style={s.inputWrap}>
                  <Ionicons name="lock-closed-outline" size={16} color="rgba(255,255,255,0.30)" style={s.inputIcon} />
                  <TextInput
                    ref={pwRef}
                    style={s.input}
                    value={password}
                    onChangeText={t => { setPassword(t); setError(''); }}
                    placeholder="••••••••"
                    placeholderTextColor="rgba(255,255,255,0.22)"
                    textContentType="password"
                    autoComplete="current-password"
                    secureTextEntry={!showPw}
                    returnKeyType="done"
                    onSubmitEditing={handleSignIn}
                    selectionColor={BLUE}
                  />
                  <Pressable onPress={() => setShowPw(v => !v)} style={s.eyeBtn}>
                    <Ionicons
                      name={showPw ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color="rgba(255,255,255,0.30)"
                    />
                  </Pressable>
                </View>
              </View>

              {/* Forgot */}
              <Pressable
                style={({ pressed }) => [s.forgotBtn, pressed && { opacity: 0.65 }]}
                onPress={() => router.push('/forgot-password')}
              >
                <Text style={s.forgotText}>Forgot Password?</Text>
              </Pressable>

              {/* Sign In */}
              <Pressable
                style={({ pressed }) => [s.signInBtn, pressed && { opacity: 0.85 }]}
                onPress={handleSignIn}
                disabled={loading}
              >
                <LinearGradient
                  colors={[BLUE, '#3a7bd5']}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
                {loading
                  ? <ActivityIndicator color="#ffffff" size="small" />
                  : <Text style={s.signInBtnText}>Sign In</Text>
                }
              </Pressable>
            </View>

            {/* ── Divider ────────────────────────────────────────────── */}
            <View style={s.divider}>
              <View style={s.dividerLine} />
              <Text style={s.dividerText}>or</Text>
              <View style={s.dividerLine} />
            </View>

            {/* ── Magic link section ──────────────────────────────────── */}
            {!magicSent ? (
              <View style={s.magicCard}>
                <LinearGradient
                  colors={['rgba(255,255,255,0.04)', 'rgba(0,0,0,0.00)']}
                  start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                  style={StyleSheet.absoluteFill} pointerEvents="none"
                />

                {!magicOpen ? (
                  /* Collapsed — just a button */
                  <Pressable
                    style={({ pressed }) => [s.magicTrigger, pressed && { opacity: 0.72 }]}
                    onPress={() => setMagicOpen(true)}
                  >
                    <Ionicons name="flash-outline" size={18} color={BLUE} />
                    <Text style={s.magicTriggerText}>Sign in with Magic Link</Text>
                  </Pressable>
                ) : (
                  /* Expanded — email input + send button */
                  <>
                    <Text style={s.magicTitle}>Magic Link</Text>
                    <Text style={s.magicSubtitle}>
                      Enter your email and we'll send a one-tap sign-in link — no password needed.
                    </Text>

                    {!!magicError && (
                      <View style={s.errorBox}>
                        <Ionicons name="alert-circle-outline" size={15} color="#ff6b6b" />
                        <Text style={s.errorText}>{magicError}</Text>
                      </View>
                    )}

                    <View style={s.inputGroup}>
                      <Text style={s.inputLabel}>EMAIL</Text>
                      <View style={s.inputWrap}>
                        <Ionicons name="mail-outline" size={16} color="rgba(255,255,255,0.30)" style={s.inputIcon} />
                        <TextInput
                          style={s.input}
                          value={magicEmail}
                          onChangeText={t => { setMagicEmail(t); setMagicError(''); }}
                          placeholder="you@example.com"
                          placeholderTextColor="rgba(255,255,255,0.22)"
                          textContentType="emailAddress"
                          autoComplete="email"
                          keyboardType="email-address"
                          autoCapitalize="none"
                          autoCorrect={false}
                          returnKeyType="send"
                          onSubmitEditing={handleMagicLink}
                          selectionColor={BLUE}
                          autoFocus
                        />
                      </View>
                    </View>

                    <Pressable
                      style={({ pressed }) => [s.magicSendBtn, pressed && { opacity: 0.85 }]}
                      onPress={handleMagicLink}
                      disabled={magicLoading}
                    >
                      <LinearGradient
                        colors={['rgba(74,144,226,0.25)', 'rgba(58,123,213,0.20)']}
                        start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                        style={StyleSheet.absoluteFill}
                      />
                      {magicLoading
                        ? <ActivityIndicator color={BLUE} size="small" />
                        : <>
                            <Ionicons name="flash-outline" size={16} color={BLUE} style={{ marginRight: 8 }} />
                            <Text style={s.magicSendBtnText}>Send Magic Link</Text>
                          </>
                      }
                    </Pressable>

                    <Pressable
                      style={({ pressed }) => [s.cancelMagic, pressed && { opacity: 0.6 }]}
                      onPress={() => { setMagicOpen(false); setMagicEmail(''); setMagicError(''); }}
                    >
                      <Text style={s.cancelMagicText}>Cancel</Text>
                    </Pressable>
                  </>
                )}
              </View>
            ) : (
              /* Magic link sent success */
              <View style={s.magicCard}>
                <LinearGradient
                  colors={['rgba(74,144,226,0.10)', 'rgba(0,0,0,0.00)']}
                  start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                  style={StyleSheet.absoluteFill} pointerEvents="none"
                />
                <Ionicons name="mail-unread-outline" size={28} color={BLUE} style={{ marginBottom: 8 }} />
                <Text style={s.magicSentTitle}>Check your inbox</Text>
                <Text style={s.magicSentBody}>
                  We sent a magic link to{' '}
                  <Text style={{ color: '#ffffff', fontWeight: '700' }}>{magicEmail.trim().toLowerCase()}</Text>
                  .{'\n'}Tap it to sign in instantly.
                </Text>

                <View style={s.resendRow}>
                  <Text style={s.resendHint}>Didn't get it? </Text>
                  <Pressable
                    onPress={handleMagicResend}
                    disabled={magicCountdown > 0 || magicLoading}
                    style={({ pressed }) => pressed && { opacity: 0.7 }}
                  >
                    {magicLoading ? (
                      <ActivityIndicator size="small" color={BLUE} />
                    ) : magicCountdown > 0 ? (
                      <Text style={s.resendDisabled}>Resend in {magicCountdown}s</Text>
                    ) : (
                      <Text style={s.resendActive}>Resend</Text>
                    )}
                  </Pressable>
                </View>

                <Pressable
                  style={({ pressed }) => [s.cancelMagic, { marginTop: 4 }, pressed && { opacity: 0.6 }]}
                  onPress={() => { setMagicSent(false); setMagicOpen(false); setMagicEmail(''); }}
                >
                  <Text style={s.cancelMagicText}>Use a different method</Text>
                </Pressable>
              </View>
            )}

            {/* Sign up link */}
            <View style={s.footer}>
              <Text style={s.footerText}>Don't have an account? </Text>
              <Pressable
                style={({ pressed }) => pressed && { opacity: 0.65 }}
                onPress={() => router.replace('/signup')}
              >
                <Text style={s.footerLink}>Sign Up</Text>
              </Pressable>
            </View>

            {/* Browse first, sign up later */}
            <Pressable
              style={({ pressed }) => [s.guestBtn, pressed && { opacity: 0.6 }]}
              onPress={enterGuestMode}
            >
              <Text style={s.guestText}>Explore without an account</Text>
              <Ionicons name="arrow-forward" size={14} color="rgba(255,255,255,0.40)" />
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root:  { flex: 1 },
  safe:  { flex: 1 },
  kav:   { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 40 },

  top: { alignItems: 'center', paddingTop: 40, paddingBottom: 12 },
  logo: {
    fontSize: 48, fontWeight: '900', color: '#ffffff',
    letterSpacing: -1.5, marginTop: -8,
  },
  tagline: {
    fontSize: 13, color: 'rgba(255,255,255,0.50)', fontWeight: '500',
    letterSpacing: 0.2, marginTop: 4,
  },

  card: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    padding: 24, overflow: 'hidden', marginTop: 8,
  },
  cardTitle:    { fontSize: 22, fontWeight: '800', color: '#ffffff', marginBottom: 4 },
  cardSubtitle: { fontSize: 14, color: 'rgba(255,255,255,0.60)', marginBottom: 20 },

  errorBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: 'rgba(255,107,107,0.12)',
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,107,107,0.30)',
    paddingHorizontal: 14, paddingVertical: 10, marginBottom: 16,
  },
  errorText: { fontSize: 13, color: '#ff6b6b', lineHeight: 18 },

  inputGroup: { marginBottom: 16 },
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
  eyeBtn:    { padding: 4, marginLeft: 6 },

  forgotBtn:  { alignSelf: 'flex-end', paddingVertical: 4, marginBottom: 20 },
  forgotText: { fontSize: 13, color: BLUE, fontWeight: '600' },

  signInBtn: {
    borderRadius: 16, paddingVertical: 16,
    alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', minHeight: 52,
    shadowColor: BLUE, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.50, shadowRadius: 16,
  },
  signInBtnText: { fontSize: 16, fontWeight: '800', color: '#ffffff' },

  // ── Divider ──────────────────────────────────────────────────────────────
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.10)' },
  dividerText: { fontSize: 12, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },

  // ── Magic link card ───────────────────────────────────────────────────────
  magicCard: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 20, borderWidth: 1, borderColor: 'rgba(74,144,226,0.18)',
    padding: 20, overflow: 'hidden', gap: 12,
  },
  magicTrigger: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 4,
  },
  magicTriggerText: { fontSize: 15, color: BLUE, fontWeight: '700' },

  magicTitle:   { fontSize: 17, fontWeight: '800', color: '#ffffff' },
  magicSubtitle:{ fontSize: 13, color: 'rgba(255,255,255,0.60)', lineHeight: 18 },

  magicSendBtn: {
    flexDirection: 'row',
    borderRadius: 14, paddingVertical: 14,
    alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', minHeight: 48,
    borderWidth: 1, borderColor: 'rgba(74,144,226,0.35)',
  },
  magicSendBtnText: { fontSize: 15, fontWeight: '700', color: BLUE },

  cancelMagic:     { alignItems: 'center' },
  cancelMagicText: { fontSize: 12, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },

  magicSentTitle: { fontSize: 18, fontWeight: '800', color: '#ffffff', textAlign: 'center' },
  magicSentBody:  { fontSize: 13, color: 'rgba(255,255,255,0.60)', textAlign: 'center', lineHeight: 20 },

  resendRow:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  resendHint:     { fontSize: 13, color: 'rgba(255,255,255,0.50)' },
  resendActive:   { fontSize: 13, color: BLUE, fontWeight: '700' },
  resendDisabled: { fontSize: 13, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },

  footer:     { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingTop: 28 },
  footerText: { fontSize: 14, color: 'rgba(255,255,255,0.60)' },
  footerLink: { fontSize: 14, color: BLUE, fontWeight: '700' },
  skipBtn: {
    position: 'absolute', right: 20, zIndex: 10,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
  },
  skipText: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.85)' },
  guestBtn:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 16, marginTop: 4 },
  guestText:  { fontSize: 14, color: 'rgba(255,255,255,0.60)', fontWeight: '600' },
});
