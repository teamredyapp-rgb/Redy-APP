import { AppBackground } from '@/components/AppBackground';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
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

export default function ResetPasswordScreen() {
  const [password, setPassword] = useState('');
  const [confirm,  setConfirm]  = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const [done,     setDone]     = useState(false);
  const [showPw,   setShowPw]   = useState(false);
  const [showCf,   setShowCf]   = useState(false);

  const cfRef = useRef<ComponentRef<typeof TextInput>>(null);

  // After success, navigate to login after 2 s
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => router.replace('/login'), 2200);
    return () => clearTimeout(t);
  }, [done]);

  async function handleReset() {
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match — please check and try again.");
      return;
    }
    setLoading(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) {
        setError(err.message);
        return;
      }
      setDone(true);
    } finally {
      setLoading(false);
    }
  }

  // ── Success ──────────────────────────────────────────────────────────────
  if (done) {
    return (
      <View style={s.root}>
        <AppBackground />
        <SafeAreaView style={s.safe}>
          <View style={s.successCenter}>
            <View style={s.successIcon}>
              <Ionicons name="checkmark-circle" size={64} color={GREEN} />
            </View>
            <Text style={s.successTitle}>Password updated!</Text>
            <Text style={s.successBody}>You're all set. Taking you back to sign in…</Text>

            <View style={s.dotsRow}>
              {[0, 1, 2].map(i => (
                <View key={i} style={[s.dot, { opacity: 0.3 + i * 0.25 }]} />
              ))}
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // ── Form ─────────────────────────────────────────────────────────────────
  return (
    <View style={s.root}>
      <AppBackground />
      <SafeAreaView style={s.safe}>
        <KeyboardAvoidingView
          style={s.kav}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={s.center}>
            <View style={s.iconWrap}>
              <Ionicons name="lock-closed-outline" size={32} color={BLUE} />
            </View>

            <Text style={s.title}>Choose a new password</Text>
            <Text style={s.subtitle}>Make it something you'll remember — at least 8 characters.</Text>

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

              {/* New password */}
              <View style={s.inputGroup}>
                <Text style={s.inputLabel}>NEW PASSWORD</Text>
                <View style={s.inputWrap}>
                  <Ionicons name="lock-closed-outline" size={16} color="rgba(255,255,255,0.30)" style={s.inputIcon} />
                  <TextInput
                    style={s.input}
                    value={password}
                    onChangeText={t => { setPassword(t); setError(''); }}
                    placeholder="At least 8 characters"
                    placeholderTextColor="rgba(255,255,255,0.22)"
                    secureTextEntry={!showPw}
                    returnKeyType="next"
                    onSubmitEditing={() => cfRef.current?.focus()}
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
                {/* Strength bar */}
                {password.length > 0 && (
                  <View style={s.strengthRow}>
                    {[1,2,3,4].map(i => (
                      <View
                        key={i}
                        style={[
                          s.strengthBar,
                          { backgroundColor: password.length >= i * 2
                            ? (password.length >= 8 ? GREEN : '#ff9500')
                            : 'rgba(255,255,255,0.08)' },
                        ]}
                      />
                    ))}
                    <Text style={s.strengthLabel}>
                      {password.length < 4 ? 'Weak' : password.length < 8 ? 'Almost there' : 'Strong'}
                    </Text>
                  </View>
                )}
              </View>

              {/* Confirm password */}
              <View style={s.inputGroup}>
                <Text style={s.inputLabel}>CONFIRM NEW PASSWORD</Text>
                <View style={[s.inputWrap, confirm && password !== confirm && s.inputWrapError]}>
                  <Ionicons name="shield-checkmark-outline" size={16} color="rgba(255,255,255,0.30)" style={s.inputIcon} />
                  <TextInput
                    ref={cfRef}
                    style={s.input}
                    value={confirm}
                    onChangeText={t => { setConfirm(t); setError(''); }}
                    placeholder="Repeat your new password"
                    placeholderTextColor="rgba(255,255,255,0.22)"
                    secureTextEntry={!showCf}
                    returnKeyType="done"
                    onSubmitEditing={handleReset}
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

              <Pressable
                style={({ pressed }) => [s.resetBtn, pressed && { opacity: 0.85 }]}
                onPress={handleReset}
                disabled={loading}
              >
                <LinearGradient
                  colors={[BLUE, '#3a7bd5']}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
                {loading
                  ? <ActivityIndicator color="#ffffff" size="small" />
                  : <Text style={s.resetBtnText}>Update Password</Text>
                }
              </Pressable>
            </View>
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

  // ── Success ──────────────────────────────────────────────────────────────
  successCenter: {
    flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40,
  },
  successIcon:  { marginBottom: 24 },
  successTitle: { fontSize: 28, fontWeight: '900', color: '#ffffff', marginBottom: 12, textAlign: 'center' },
  successBody:  { fontSize: 15, color: 'rgba(255,255,255,0.60)', textAlign: 'center', lineHeight: 22 },
  dotsRow:      { flexDirection: 'row', gap: 8, marginTop: 32 },
  dot:          { width: 8, height: 8, borderRadius: 4, backgroundColor: GREEN },

  // ── Form ─────────────────────────────────────────────────────────────────
  center: { flex: 1, paddingHorizontal: 24, paddingTop: 56, alignItems: 'center' },

  iconWrap: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: 'rgba(74,144,226,0.14)',
    borderWidth: 1, borderColor: 'rgba(74,144,226,0.30)',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 20,
  },
  title:    { fontSize: 24, fontWeight: '800', color: '#ffffff', marginBottom: 10, textAlign: 'center' },
  subtitle: { fontSize: 14, color: 'rgba(255,255,255,0.60)', textAlign: 'center', lineHeight: 20, marginBottom: 28 },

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
  inputIcon:      { marginRight: 10 },
  input:          { flex: 1, minWidth: 0, fontSize: 15, color: '#ffffff', padding: 0 },
  eyeBtn:         { padding: 4, marginLeft: 6 },

  strengthRow:  { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  strengthBar:  { flex: 1, height: 3, borderRadius: 2 },
  strengthLabel:{ fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', marginLeft: 4 },

  matchError: { fontSize: 11, color: '#ff6b6b', fontWeight: '600', marginTop: 5 },

  resetBtn: {
    borderRadius: 16, paddingVertical: 16,
    alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', minHeight: 52, marginTop: 4,
    shadowColor: BLUE, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.50, shadowRadius: 16,
  },
  resetBtnText: { fontSize: 16, fontWeight: '800', color: '#ffffff' },
});
