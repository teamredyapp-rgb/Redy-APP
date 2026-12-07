import { rememberEmail } from '@/lib/savedLogin';
import { enterGuestMode } from '@/lib/accountGate';
import { AppBackground } from '@/components/AppBackground';
import { BreathingOrb } from '@/components/BreathingOrb';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';

const BLUE = '#4a90e2';

export default function SignupScreen() {
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [confirm,  setConfirm]  = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const [showPw,   setShowPw]   = useState(false);
  const [showCf,   setShowCf]   = useState(false);

  const pwRef = useRef<ComponentRef<typeof TextInput>>(null);
  const cfRef = useRef<ComponentRef<typeof TextInput>>(null);

  function validate(): string | null {
    const e = email.trim().toLowerCase();
    if (!e.includes('@')) return 'Please enter a valid email address.';
    if (password.length < 8)    return 'Password must be at least 8 characters.';
    if (password !== confirm)   return 'Passwords do not match.';
    return null;
  }

  async function handleSignUp() {
    setError('');
    const validationError = validate();
    if (validationError) { setError(validationError); return; }

    setLoading(true);
    try {
      const { data, error: err } = await supabase.auth.signUp({
        email:    email.trim().toLowerCase(),
        password,
      });
      if (err) {
        setError(
          err.message.toLowerCase().includes('already registered')
            ? 'An account with that email already exists. Try signing in instead.'
            : err.message,
        );
        return;
      }
      rememberEmail(email);
      if (data.session) {
        // Email confirmation disabled — user is immediately signed in
        router.replace('/onboarding');
      } else {
        // Email confirmation required — show verification screen
        router.replace(`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={s.root}>
      <AppBackground />
      <SafeAreaView style={s.safe}>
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
              <BreathingOrb color={BLUE} size={52} />
              <Text style={s.logo}>Redy</Text>
              <Text style={s.tagline}>Start your journey today</Text>
            </View>

            {/* Card */}
            <View style={s.card}>
              <LinearGradient
                colors={['rgba(255,255,255,0.06)', 'rgba(0,0,0,0.00)']}
                start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill} pointerEvents="none"
              />

              <Text style={s.cardTitle}>Create account</Text>
              <Text style={s.cardSubtitle}>It's free and takes 30 seconds</Text>

              {/* Error */}
              {!!error && (
                <View style={s.errorBox}>
                  <Ionicons name="alert-circle-outline" size={15} color="#ff6b6b" />
                  <Text style={s.errorText}>{error}</Text>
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
                    onChangeText={t => { setEmail(t); setError(''); }}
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
                    placeholder="At least 8 characters"
                    placeholderTextColor="rgba(255,255,255,0.22)"
                    textContentType="newPassword"
                    autoComplete="new-password"
                    passwordRules="minlength: 8;"
                    secureTextEntry={!showPw}
                    returnKeyType="next"
                    onSubmitEditing={() => cfRef.current?.focus()}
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
                {password.length > 0 && (
                  <View style={s.strengthRow}>
                    {[1,2,3,4].map(i => (
                      <View
                        key={i}
                        style={[
                          s.strengthBar,
                          { backgroundColor: password.length >= i * 2
                            ? (password.length >= 8 ? '#3ecf8e' : '#ff9500')
                            : 'rgba(255,255,255,0.08)' },
                        ]}
                      />
                    ))}
                    <Text style={s.strengthLabel}>
                      {password.length < 4 ? 'Weak' : password.length < 8 ? 'Almost' : 'Strong'}
                    </Text>
                  </View>
                )}
              </View>

              {/* Confirm Password */}
              <View style={s.inputGroup}>
                <Text style={s.inputLabel}>CONFIRM PASSWORD</Text>
                <View style={[
                  s.inputWrap,
                  confirm && password !== confirm && s.inputWrapError,
                ]}>
                  <Ionicons name="shield-checkmark-outline" size={16} color="rgba(255,255,255,0.30)" style={s.inputIcon} />
                  <TextInput
                    ref={cfRef}
                    style={s.input}
                    value={confirm}
                    onChangeText={t => { setConfirm(t); setError(''); }}
                    placeholder="Repeat password"
                    placeholderTextColor="rgba(255,255,255,0.22)"
                    textContentType="newPassword"
                    autoComplete="new-password"
                    secureTextEntry={!showCf}
                    returnKeyType="done"
                    onSubmitEditing={handleSignUp}
                    selectionColor={BLUE}
                  />
                  <Pressable onPress={() => setShowCf(v => !v)} style={s.eyeBtn}>
                    <Ionicons
                      name={showCf ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color="rgba(255,255,255,0.30)"
                    />
                  </Pressable>
                </View>
                {confirm.length > 0 && password !== confirm && (
                  <Text style={s.matchError}>Passwords don't match</Text>
                )}
              </View>

              {/* Create Account */}
              <Pressable
                style={({ pressed }) => [s.createBtn, pressed && { opacity: 0.85 }]}
                onPress={handleSignUp}
                disabled={loading}
              >
                <LinearGradient
                  colors={[BLUE, '#3a7bd5']}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
                {loading
                  ? <ActivityIndicator color="#ffffff" size="small" />
                  : <Text style={s.createBtnText}>Create Account</Text>
                }
              </Pressable>

              <Text style={s.terms}>
                By signing up you agree to our Terms of Service and Privacy Policy.
              </Text>
            </View>

            {/* Sign in link */}
            <View style={s.footer}>
              <Text style={s.footerText}>Already have an account? </Text>
              <Pressable
                style={({ pressed }) => pressed && { opacity: 0.65 }}
                onPress={() => router.replace('/login')}
              >
                <Text style={s.footerLink}>Sign In</Text>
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

  top: { alignItems: 'center', paddingTop: 32, paddingBottom: 8 },
  logo: {
    fontSize: 44, fontWeight: '900', color: '#ffffff',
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
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(255,107,107,0.12)',
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,107,107,0.30)',
    paddingHorizontal: 14, paddingVertical: 10, marginBottom: 16,
  },
  errorText: { fontSize: 13, color: '#ff6b6b', flex: 1, lineHeight: 18 },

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
  inputWrapError: { borderColor: 'rgba(255,107,107,0.50)' },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, minWidth: 0, fontSize: 15, color: '#ffffff', padding: 0 },
  eyeBtn: { padding: 4, marginLeft: 6 },

  strengthRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  strengthBar: { flex: 1, height: 3, borderRadius: 2 },
  strengthLabel: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', marginLeft: 4 },

  matchError: { fontSize: 11, color: '#ff6b6b', fontWeight: '600', marginTop: 5 },

  createBtn: {
    borderRadius: 16, paddingVertical: 16,
    alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', minHeight: 52, marginTop: 4,
    shadowColor: BLUE, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.50, shadowRadius: 16,
  },
  createBtnText: { fontSize: 16, fontWeight: '800', color: '#ffffff' },

  terms: {
    fontSize: 11, color: 'rgba(255,255,255,0.50)', textAlign: 'center',
    marginTop: 16, lineHeight: 16,
  },

  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingTop: 24 },
  footerText: { fontSize: 14, color: 'rgba(255,255,255,0.60)' },
  footerLink: { fontSize: 14, color: BLUE, fontWeight: '700' },
  guestBtn:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 16, marginTop: 4 },
  guestText:  { fontSize: 14, color: 'rgba(255,255,255,0.60)', fontWeight: '600' },
});
