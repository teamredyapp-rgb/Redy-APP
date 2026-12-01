/**
 * app/onboarding.tsx — First-launch 7-screen onboarding flow.
 *
 * Screens
 * ───────
 *  0  Welcome           Breathing orb, title, tagline, Get Started
 *  1  Name              First name input
 *  2  Body Stats        Current weight, goal weight, height ft+in
 *  3  Your Goal         2×2 goal-card grid
 *  4  Activity Level    4 stacked activity cards
 *  5  Recovery Intro    Recovery orb, copy about the morning check-in score
 *  6  You're Redy       Name + calculated macros + fireworks + Launch button
 *
 * On completion: upserts Supabase profile + sets AsyncStorage flag.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBackground } from '@/components/AppBackground';
import { upsertProfile } from '@/lib/database';
import { useAuth } from '@/lib/authContext';
import {
  UnitSystem,
  cmToFtIn,
  ftInToCm,
  kgToLbs,
  lbsToKg,
} from '@/lib/unitSystem';
import { OB_KEY } from '@/lib/onboardingStatus';

// ─── Constants ─────────────────────────────────────────────────────────────────

const ACCENT  = '#4a90e2';
const { width: SW } = Dimensions.get('window');

const GOALS = [
  { id: 'lose_weight',          label: 'Lose Weight',          icon: 'flame'   as const, color: '#ff9500' },
  { id: 'build_muscle',         label: 'Build Muscle',         icon: 'barbell' as const, color: '#4a90e2' },
  { id: 'improve_performance',  label: 'Improve Performance',  icon: 'flash'   as const, color: '#ffd93d' },
  { id: 'stay_healthy',         label: 'Stay Healthy',         icon: 'heart'   as const, color: '#ff6b6b' },
];

const ACTIVITY_LEVELS = [
  { id: 'sedentary',          label: 'Sedentary',          sub: 'Desk job, little or no exercise'   },
  { id: 'lightly_active',     label: 'Lightly Active',     sub: '1–3 light workouts per week'       },
  { id: 'moderately_active',  label: 'Moderately Active',  sub: '3–5 workouts per week'             },
  { id: 'very_active',        label: 'Very Active',        sub: '6+ workouts/week or physical job'  },
];

const ACTIVITY_MULT: Record<string, number> = {
  sedentary: 1.2, lightly_active: 1.375, moderately_active: 1.55, very_active: 1.725,
};

const GOAL_KCAL_DELTA: Record<string, number> = {
  lose_weight: -400, build_muscle: 250, improve_performance: 0, stay_healthy: 0,
};

const CONFETTI_COLORS = ['#4a90e2', '#ff6b6b', '#3ecf8e', '#ffd93d', '#c084fc', '#ff9500', '#4ecdc4'];

// ─── Helpers ───────────────────────────────────────────────────────────────────

type Gender = 'male' | 'female' | 'other';

function calcMacros(
  weightKg: number,
  heightCm: number,
  age: number,
  gender: Gender,
  actId: string,
  goalId: string,
) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  const bmr  = gender === 'male' ? base + 5 : gender === 'female' ? base - 161 : base - 78;
  const tdee = Math.round(bmr * (ACTIVITY_MULT[actId] ?? 1.375));
  const cals = Math.max(1200, tdee + (GOAL_KCAL_DELTA[goalId] ?? 0));

  const protein = Math.round((cals * 0.30) / 4);
  const fat     = Math.round((cals * 0.30) / 9);
  const carbs   = Math.round((cals * 0.40) / 4);

  return { cals, prot: protein, fat, carbs, tdee };
}

// ─── BreathingOrb ──────────────────────────────────────────────────────────────

function BreathingOrb({ color = ACCENT, size = 130 }: { color?: string; size?: number }) {
  const s1 = useSharedValue(1);
  const s2 = useSharedValue(1);
  const s3 = useSharedValue(1);

  useEffect(() => {
    const dur = 2600;
    const ease = Easing.inOut(Easing.ease);
    s1.value = withRepeat(withSequence(withTiming(1.14, { duration: dur, easing: ease }), withTiming(1, { duration: dur, easing: ease })), -1, false);
    s2.value = withDelay(380, withRepeat(withSequence(withTiming(1.30, { duration: dur, easing: ease }), withTiming(1, { duration: dur, easing: ease })), -1, false));
    s3.value = withDelay(760, withRepeat(withSequence(withTiming(1.50, { duration: dur, easing: ease }), withTiming(1, { duration: dur, easing: ease })), -1, false));
  }, []);

  const a1 = useAnimatedStyle(() => ({ transform: [{ scale: s1.value }] }));
  const a2 = useAnimatedStyle(() => ({ transform: [{ scale: s2.value }] }));
  const a3 = useAnimatedStyle(() => ({ transform: [{ scale: s3.value }] }));
  const container = size * 2.6;

  return (
    <View style={{ width: container, height: container, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, a3]}>
        <View style={{ width: size * 2.2, height: size * 2.2, borderRadius: size * 1.1, backgroundColor: color, opacity: 0.07 }} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, a2]}>
        <View style={{ width: size * 1.6, height: size * 1.6, borderRadius: size * 0.8, backgroundColor: color, opacity: 0.16 }} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, a1]}>
        <View style={{ width: size * 1.2, height: size * 1.2, borderRadius: size * 0.6, backgroundColor: color, opacity: 0.35 }} />
      </Animated.View>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
    </View>
  );
}

// ─── Fireworks ─────────────────────────────────────────────────────────────────

function Particle({ angle, dist, color, delay, pw, ph }: {
  angle: number; dist: number; color: string; delay: number; pw: number; ph: number;
}) {
  const prog = useSharedValue(0);
  useEffect(() => {
    prog.value = withDelay(delay, withTiming(1, { duration: 750, easing: Easing.out(Easing.quad) }));
  }, []);
  const style = useAnimatedStyle(() => {
    const p = prog.value;
    return {
      transform: [
        { translateX: Math.cos(angle) * dist * p },
        { translateY: Math.sin(angle) * dist * p },
      ],
      opacity: p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4,
    };
  });
  return <Animated.View style={[{ position: 'absolute', width: pw, height: ph, borderRadius: 2, backgroundColor: color }, style]} />;
}

function Fireworks() {
  const particles = useMemo(() =>
    Array.from({ length: 32 }, (_, i) => ({
      angle: (i / 32) * Math.PI * 2 + (Math.random() - 0.5) * 0.4,
      dist:  80 + Math.floor(Math.random() * 120),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      delay: Math.floor(Math.random() * 500),
      pw:    5 + Math.floor(Math.random() * 6),
      ph:    3 + Math.floor(Math.random() * 3),
    })), []);

  return (
    <View style={{ width: 0, height: 0, alignItems: 'center', justifyContent: 'center' }}>
      {particles.map((p, i) => <Particle key={i} {...p} />)}
    </View>
  );
}

// ─── Progress Bar ───────────────────────────────────────────────────────────────

function ProgressBar({ step }: { step: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, marginBottom: 32 }}>
      {Array.from({ length: 5 }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i < step ? ACCENT : 'rgba(255,255,255,0.12)' }} />
      ))}
    </View>
  );
}

// ─── Glow Button ───────────────────────────────────────────────────────────────

function GlowBtn({ label, onPress, disabled = false, loading = false }: {
  label: string; onPress: () => void; disabled?: boolean; loading?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [s.glowWrap, (disabled || loading) && { opacity: 0.45 }, pressed && { opacity: 0.82 }]}
    >
      <LinearGradient colors={['#4a90e2', '#5e5ce6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.glowGrad}>
        {loading
          ? <ActivityIndicator color="#fff" size="small" />
          : <Text style={s.glowText}>{label}</Text>
        }
      </LinearGradient>
    </Pressable>
  );
}

// ─── Input Field ────────────────────────────────────────────────────────────────

function Field({ label, value, onChange, placeholder, keyboardType = 'default', style: extraStyle }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; keyboardType?: any; style?: object;
}) {
  return (
    <View style={[{ marginBottom: 16 }, extraStyle]}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        style={s.fieldInput}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="rgba(255,255,255,0.22)"
        keyboardType={keyboardType}
        selectionColor={ACCENT}
        returnKeyType="done"
      />
    </View>
  );
}

// ─── Macro Card ─────────────────────────────────────────────────────────────────

function MacroCard({ label, value, unit, color }: { label: string; value: number; unit: string; color: string }) {
  return (
    <View style={s.macroCard}>
      <Text style={[s.macroNum, { color }]}>{value}</Text>
      <Text style={s.macroUnit}>{unit}</Text>
      <Text style={s.macroLabel}>{label}</Text>
    </View>
  );
}

// ─── Main Screen ────────────────────────────────────────────────────────────────

export default function OnboardingScreen() {
  const { userId } = useAuth();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);

  // Form state
  const [name,          setName]          = useState('');
  const [currentWeight, setCurrentWeight] = useState('');
  const [goalWeight,    setGoalWeight]    = useState('');
  const [heightFt,      setHeightFt]      = useState('');
  const [heightIn,      setHeightIn]      = useState('');
  const [heightCmStr,   setHeightCmStr]   = useState('');
  const [unitSystem,    setUnitSystem]    = useState<UnitSystem>('imperial');
  const [age,           setAge]           = useState('');
  const [gender,        setGender]        = useState<Gender>('other');
  const [bodyFat,       setBodyFat]       = useState('');
  const [goal,          setGoal]          = useState<string | null>(null);
  const [activityLevel, setActivityLevel] = useState<string | null>(null);
  const [saving,        setSaving]        = useState(false);

  // Slide animation
  const slideX    = useSharedValue(0);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ translateX: slideX.value }] }));

  function goTo(next: number, dir: 'fwd' | 'back') {
    const outX = dir === 'fwd' ? -SW : SW;
    const inX  = dir === 'fwd' ?  SW : -SW;
    slideX.value = withTiming(outX, { duration: 280, easing: Easing.out(Easing.quad) });
    // Apply step change after the slide-out finishes (no runOnJS needed)
    setTimeout(() => {
      setStep(next);
      slideX.value = inX;
      slideX.value = withTiming(0, { duration: 280, easing: Easing.out(Easing.quad) });
    }, 285);
  }

  // Unit toggle — auto-converts entered values
  function handleToggleUnit(next: UnitSystem) {
    if (next === unitSystem) return;

    const cw = parseFloat(currentWeight);
    if (!isNaN(cw) && cw > 0) {
      setCurrentWeight(
        next === 'metric' ? String(lbsToKg(cw)) : String(kgToLbs(cw)),
      );
    }

    const gw = parseFloat(goalWeight);
    if (!isNaN(gw) && gw > 0) {
      setGoalWeight(
        next === 'metric' ? String(lbsToKg(gw)) : String(kgToLbs(gw)),
      );
    }

    if (next === 'metric') {
      const ft = parseInt(heightFt, 10) || 0;
      const ins = parseInt(heightIn, 10) || 0;
      if (ft || ins) setHeightCmStr(String(ftInToCm(ft, ins)));
    } else {
      const cm = parseFloat(heightCmStr);
      if (!isNaN(cm) && cm > 0) {
        const { ft, inches } = cmToFtIn(cm);
        setHeightFt(String(ft));
        setHeightIn(String(inches));
      }
    }

    setUnitSystem(next);
  }

  // Computed macros for final screen — calcMacros works in kg/cm
  const macros = useMemo(() => {
    const wt  = parseFloat(currentWeight);
    const ag  = parseInt(age, 10);
    if (!wt || !ag || ag < 10 || ag > 120 || !activityLevel || !goal) return null;

    const wtKg = unitSystem === 'metric' ? wt : lbsToKg(wt);

    let htCm: number;
    if (unitSystem === 'metric') {
      htCm = parseFloat(heightCmStr) || 0;
    } else {
      htCm = ftInToCm(parseInt(heightFt, 10) || 0, parseInt(heightIn, 10) || 0);
    }
    if (htCm <= 0) return null;

    return calcMacros(wtKg, htCm, ag, gender, activityLevel, goal);
  }, [currentWeight, age, gender, heightFt, heightIn, heightCmStr, unitSystem, activityLevel, goal]);

  async function handleLaunch() {
    setSaving(true);

    // Always store weight in lbs and height in cm regardless of display unit
    const rawCW = parseFloat(currentWeight) || 0;
    const rawGW = parseFloat(goalWeight)    || 0;
    const wt    = rawCW > 0 ? (unitSystem === 'metric' ? kgToLbs(rawCW) : rawCW) : undefined;
    const gwt   = rawGW > 0 ? (unitSystem === 'metric' ? kgToLbs(rawGW) : rawGW) : undefined;

    let heightCm: number | undefined;
    if (unitSystem === 'metric') {
      const cm = parseFloat(heightCmStr);
      heightCm = cm > 0 ? cm : undefined;
    } else {
      const ft  = parseInt(heightFt, 10) || 0;
      const ins = parseInt(heightIn, 10) || 0;
      heightCm  = ft || ins ? ftInToCm(ft, ins) : undefined;
    }

    const ageNum = parseInt(age, 10);
    const bfNum  = parseFloat(bodyFat);

    // Save profile in background — don't block navigation on Supabase errors
    upsertProfile({
      id:             userId ?? '',
      username:       name.trim() || undefined,
      current_weight: wt,
      goal_weight:    gwt,
      height_cm:      heightCm,
      goal:           goal          ?? undefined,
      activity_level: activityLevel ?? undefined,
      unit_system:    unitSystem,
      age:            !isNaN(ageNum) && ageNum > 0 ? ageNum : undefined,
      gender,
      body_fat:       !isNaN(bfNum)  && bfNum  > 0 ? bfNum  : undefined,
    }).catch(() => {});

    // Mark onboarding complete and navigate — always succeeds
    try {
      await AsyncStorage.setItem(OB_KEY, 'true');
    } catch {}

    router.replace('/(tabs)');
  }

  // ─── Screen renders ──────────────────────────────────────────────────────────

  function renderStep() {
    switch (step) {

      // ── Screen 0: Welcome ──────────────────────────────────────────────────
      case 0:
        return (
          <View style={s.screenCenter}>
            <BreathingOrb color={ACCENT} size={120} />
            <Text style={s.welcomeTitle}>Redy</Text>
            <Text style={s.welcomeTagline}>Your body. Your data. Your score.</Text>
            <View style={{ height: 40 }} />
            <GlowBtn label="Get Started" onPress={() => goTo(1, 'fwd')} />
          </View>
        );

      // ── Screen 1: Name ─────────────────────────────────────────────────────
      case 1:
        return (
          <ScrollView contentContainerStyle={s.screenScroll} keyboardShouldPersistTaps="handled">
            <ProgressBar step={1} />
            <Text style={s.heading}>What should we{'\n'}call you?</Text>
            <Text style={s.sub}>No last name needed — just what you want to hear.</Text>
            <View style={{ height: 32 }} />
            <Field label="First Name" value={name} onChange={setName} placeholder="e.g. Alex" />
            <View style={{ height: 32 }} />
            <GlowBtn label="Next" onPress={() => goTo(2, 'fwd')} disabled={!name.trim()} />
            <View style={{ height: 20 }} />
            <Pressable style={s.backLink} onPress={() => goTo(0, 'back')}>
              <Ionicons name="chevron-back" size={15} color="rgba(255,255,255,0.38)" />
              <Text style={s.backLinkText}>Back</Text>
            </Pressable>
          </ScrollView>
        );

      // ── Screen 2: Body Stats ────────────────────────────────────────────────
      case 2: {
        const isMetric = unitSystem === 'metric';
        const wtUnit   = isMetric ? 'kg' : 'lbs';
        return (
          <ScrollView contentContainerStyle={s.screenScroll} keyboardShouldPersistTaps="handled">
            {/* Progress bar + unit toggle on the same row */}
            <View style={ut.headerRow}>
              <View style={ut.progressWrap}>
                {Array.from({ length: 5 }, (_, i) => (
                  <View key={i} style={[ut.progressDot, { backgroundColor: i < 2 ? ACCENT : 'rgba(255,255,255,0.12)' }]} />
                ))}
              </View>
              <View style={ut.toggle}>
                <Pressable
                  style={[ut.toggleOption, !isMetric && ut.toggleActive]}
                  onPress={() => handleToggleUnit('imperial')}
                >
                  <Text style={[ut.toggleText, !isMetric && ut.toggleTextActive]}>lbs / ft</Text>
                </Pressable>
                <Pressable
                  style={[ut.toggleOption, isMetric && ut.toggleActive]}
                  onPress={() => handleToggleUnit('metric')}
                >
                  <Text style={[ut.toggleText, isMetric && ut.toggleTextActive]}>kg / cm</Text>
                </Pressable>
              </View>
            </View>

            <Text style={s.heading}>Let's get{'\n'}your stats.</Text>
            <Text style={s.sub}>We use this to calculate your personal targets.</Text>
            <View style={{ height: 32 }} />

            <Field
              label={`Current Weight (${wtUnit})`}
              value={currentWeight}
              onChange={setCurrentWeight}
              placeholder={wtUnit}
              keyboardType="decimal-pad"
            />
            <Field
              label={`Goal Weight (${wtUnit})`}
              value={goalWeight}
              onChange={setGoalWeight}
              placeholder={wtUnit}
              keyboardType="decimal-pad"
            />

            <Text style={s.fieldLabel}>Height</Text>
            {isMetric ? (
              <Field label="" value={heightCmStr} onChange={setHeightCmStr} placeholder="cm" keyboardType="decimal-pad" />
            ) : (
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Field label="" value={heightFt} onChange={setHeightFt} placeholder="ft" keyboardType="number-pad" style={{ flex: 1 }} />
                <Field label="" value={heightIn} onChange={setHeightIn} placeholder="in" keyboardType="number-pad" style={{ flex: 1 }} />
              </View>
            )}

            <Field
              label="Age"
              value={age}
              onChange={setAge}
              placeholder="years"
              keyboardType="number-pad"
            />

            {/* Gender toggle */}
            <Text style={s.fieldLabel}>Gender</Text>
            <View style={gt.row}>
              {(['male', 'female', 'other'] as Gender[]).map(g => {
                const labels: Record<Gender, string> = { male: 'Male', female: 'Female', other: 'Prefer not to say' };
                const active = gender === g;
                return (
                  <Pressable
                    key={g}
                    style={[gt.option, active && gt.optionActive]}
                    onPress={() => setGender(g)}
                  >
                    <Text style={[gt.optionText, active && gt.optionTextActive]}>{labels[g]}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Field
              label="Body Fat % (optional)"
              value={bodyFat}
              onChange={setBodyFat}
              placeholder="e.g. 18"
              keyboardType="decimal-pad"
            />

            <View style={{ height: 16 }} />
            <GlowBtn label="Next" onPress={() => goTo(3, 'fwd')} disabled={!currentWeight.trim() || !age.trim()} />
            <View style={{ height: 20 }} />
            <Pressable style={s.backLink} onPress={() => goTo(1, 'back')}>
              <Ionicons name="chevron-back" size={15} color="rgba(255,255,255,0.38)" />
              <Text style={s.backLinkText}>Back</Text>
            </Pressable>
          </ScrollView>
        );
      }

      // ── Screen 3: Your Goal ─────────────────────────────────────────────────
      case 3:
        return (
          <ScrollView contentContainerStyle={s.screenScroll} keyboardShouldPersistTaps="handled">
            <ProgressBar step={3} />
            <Text style={s.heading}>What's your{'\n'}main goal?</Text>
            <Text style={s.sub}>Pick the one that matters most right now.</Text>
            <View style={{ height: 28 }} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {GOALS.map(g => {
                const active = goal === g.id;
                return (
                  <Pressable
                    key={g.id}
                    style={[s.goalCard, { borderColor: active ? g.color : 'rgba(255,255,255,0.10)' }]}
                    onPress={() => setGoal(g.id)}
                  >
                    <View style={[s.goalIcon, { backgroundColor: g.color + '22' }]}>
                      <Ionicons name={g.icon} size={24} color={g.color} />
                    </View>
                    <Text style={[s.goalLabel, active && { color: g.color }]}>{g.label}</Text>
                    {active && (
                      <View style={[s.goalCheck, { backgroundColor: g.color }]}>
                        <Ionicons name="checkmark" size={11} color="#fff" />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
            <View style={{ height: 32 }} />
            <GlowBtn label="Next" onPress={() => goTo(4, 'fwd')} disabled={!goal} />
            <View style={{ height: 20 }} />
            <Pressable style={s.backLink} onPress={() => goTo(2, 'back')}>
              <Ionicons name="chevron-back" size={15} color="rgba(255,255,255,0.38)" />
              <Text style={s.backLinkText}>Back</Text>
            </Pressable>
          </ScrollView>
        );

      // ── Screen 4: Activity Level ────────────────────────────────────────────
      case 4:
        return (
          <ScrollView contentContainerStyle={s.screenScroll} keyboardShouldPersistTaps="handled">
            <ProgressBar step={4} />
            <Text style={s.heading}>How active{'\n'}are you right now?</Text>
            <Text style={s.sub}>Be honest — we'll set your targets to match.</Text>
            <View style={{ height: 24 }} />
            {ACTIVITY_LEVELS.map(a => {
              const active = activityLevel === a.id;
              return (
                <Pressable
                  key={a.id}
                  style={[s.actCard, active && s.actCardActive]}
                  onPress={() => setActivityLevel(a.id)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[s.actLabel, active && { color: ACCENT }]}>{a.label}</Text>
                    <Text style={s.actSub}>{a.sub}</Text>
                  </View>
                  {active && <Ionicons name="checkmark-circle" size={22} color={ACCENT} />}
                </Pressable>
              );
            })}
            <View style={{ height: 24 }} />
            <GlowBtn label="Next" onPress={() => goTo(5, 'fwd')} disabled={!activityLevel} />
            <View style={{ height: 20 }} />
            <Pressable style={s.backLink} onPress={() => goTo(3, 'back')}>
              <Ionicons name="chevron-back" size={15} color="rgba(255,255,255,0.38)" />
              <Text style={s.backLinkText}>Back</Text>
            </Pressable>
          </ScrollView>
        );

      // ── Screen 5: Recovery Intro ────────────────────────────────────────────
      case 5:
        return (
          <View style={s.screenCenter}>
            <ProgressBar step={5} />
            <BreathingOrb color="#3ecf8e" size={100} />
            <View style={{ height: 32 }} />
            <Text style={s.heading}>Meet your{'\n'}Recovery Score</Text>
            <Text style={[s.sub, { textAlign: 'center', marginTop: 14 }]}>
              Every morning, Redy asks you 4 questions:{'\n'}sleep, energy, soreness, and mood.{'\n\n'}
              The answers produce a 1–10 score that tells you{'\n'}how hard to push today.
            </Text>
            <View style={{ height: 40 }} />
            <GlowBtn label="Got it →" onPress={() => goTo(6, 'fwd')} />
            <View style={{ height: 20 }} />
            <Pressable style={s.backLink} onPress={() => goTo(4, 'back')}>
              <Ionicons name="chevron-back" size={15} color="rgba(255,255,255,0.38)" />
              <Text style={s.backLinkText}>Back</Text>
            </Pressable>
          </View>
        );

      // ── Screen 6: You're Redy ───────────────────────────────────────────────
      case 6: {
        return (
          <ScrollView contentContainerStyle={[s.screenScroll, { alignItems: 'center' }]}>
            {/* Fireworks burst — positioned behind the heading */}
            <View style={{ marginTop: 16, marginBottom: 24 }}>
              <Fireworks />
              <Text style={s.readyTitle}>You're Redy{name.trim() ? `, ${name.trim()}` : ''}! 🎉</Text>
            </View>

            <Text style={[s.sub, { textAlign: 'center', marginBottom: 32 }]}>
              Here are your daily targets based on{'\n'}your stats and goal.
            </Text>

            {macros ? (
              <>
                <View style={s.macroRow}>
                  <MacroCard label="Calories" value={macros.cals}  unit="cal" color="#ffd93d" />
                </View>
                <View style={s.macroRow}>
                  <MacroCard label="Protein" value={macros.prot}  unit="g" color="#4a90e2" />
                  <MacroCard label="Carbs"   value={macros.carbs} unit="g" color="#ff9500" />
                  <MacroCard label="Fat"     value={macros.fat}   unit="g" color="#ff6b6b" />
                </View>
              </>
            ) : (
              <Text style={[s.sub, { textAlign: 'center', marginBottom: 32 }]}>
                Add your weight to see personalised targets.
              </Text>
            )}

            <Text style={[s.sub, { textAlign: 'center', marginTop: 16, marginBottom: 36 }]}>
              You can update all of this any time{'\n'}from your profile settings.
            </Text>

            <GlowBtn label="Launch Redy" onPress={handleLaunch} loading={saving} />
          </ScrollView>
        );
      }

      default:
        return null;
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <AppBackground />
      <Animated.View style={[{ flex: 1 }, animStyle]}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={0}
        >
          <View style={[s.safe, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}>
            {renderStep()}
          </View>
        </KeyboardAvoidingView>
      </Animated.View>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safe: {
    flex: 1,
    paddingHorizontal: 24,
  },

  // Screen layouts
  screenCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 16,
  },
  screenScroll: {
    paddingBottom: 16,
  },

  // Welcome
  welcomeTitle: {
    fontSize: 52,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -1,
    marginTop: 24,
  },
  welcomeTagline: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.50)',
    fontWeight: '500',
    marginTop: 10,
    letterSpacing: 0.2,
  },

  // Typography
  heading: {
    fontSize: 34,
    fontWeight: '900',
    color: '#ffffff',
    lineHeight: 40,
    letterSpacing: -0.5,
    marginBottom: 10,
  },
  sub: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.45)',
    lineHeight: 22,
    fontWeight: '500',
  },

  // Inputs
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.40)',
    letterSpacing: 0.9,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  fieldInput: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 17,
    color: '#ffffff',
    fontWeight: '600',
  },

  // Glow button
  glowWrap: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: ACCENT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
    width: '100%',
  },
  glowGrad: {
    paddingVertical: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.3,
  },

  // Back link
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  backLinkText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.38)',
    fontWeight: '600',
  },

  // Goal cards (2×2 grid)
  goalCard: {
    width: (SW - 48 - 12) / 2,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 18,
    gap: 10,
    position: 'relative',
  },
  goalIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
    lineHeight: 18,
  },
  goalCheck: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Activity cards
  actCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginBottom: 10,
    gap: 12,
  },
  actCardActive: {
    backgroundColor: 'rgba(74,144,226,0.12)',
    borderColor: 'rgba(74,144,226,0.45)',
  },
  actLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 3,
  },
  actSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.38)',
    fontWeight: '500',
  },

  // Macro cards
  macroRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
    width: '100%',
  },
  macroCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingVertical: 18,
    alignItems: 'center',
    gap: 2,
  },
  macroNum: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  macroUnit: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.40)',
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  macroLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.55)',
    fontWeight: '600',
    marginTop: 2,
  },

  // Final screen
  readyTitle: {
    fontSize: 32,
    fontWeight: '900',
    color: '#ffffff',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
});

// ─── Gender toggle styles ──────────────────────────────────────────────────────

const gt = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  option: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
  },
  optionActive: {
    backgroundColor: 'rgba(74,144,226,0.18)',
    borderColor: 'rgba(74,144,226,0.55)',
  },
  optionText: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.38)',
  },
  optionTextActive: {
    color: ACCENT,
  },
});

// ─── Unit toggle styles ────────────────────────────────────────────────────────

const ut = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 32,
    gap: 12,
  },
  progressWrap: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  progressDot: {
    flex: 1,
    height: 3,
    borderRadius: 2,
  },
  toggle: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    padding: 3,
  },
  toggleOption: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 17,
  },
  toggleActive: {
    backgroundColor: 'rgba(74,144,226,0.28)',
  },
  toggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.32)',
    letterSpacing: 0.3,
  },
  toggleTextActive: {
    color: ACCENT,
  },
});
