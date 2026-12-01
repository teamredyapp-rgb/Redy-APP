import { DONE_BAR_ID, KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { DEFAULT_TARGETS } from '@/lib/nutritionTargets';
import { refreshProgress, resetProgress, useProgress } from '@/lib/progressData';
import { STEPS_GOAL, useStepsToday } from '@/lib/useSteps';
import { levelFromXP, rankForLevel } from '@/lib/xp';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { AppBackground } from '@/components/AppBackground';
import { SaveToast, ToastStatus } from '@/components/SaveToast';
import {
  LogExerciseDetail,
  WorkoutTemplateWithExercises,
  fetchLastWorkoutLogByName,
  fetchLatestRecoveryLog,
  fetchProfile,
  fetchTodayFoodLogs,
  fetchTotalXP,
  fetchWorkoutTemplates,
  insertXPLog,
  logWeight,
  upsertProfile,
  type RecoveryLog,
} from '@/lib/database';
import { useAuth } from '@/lib/authContext';
import { useWorkout } from '@/lib/workoutContext';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UnitSystem, kgToLbs, lbsToKg, weightLabel } from '@/lib/unitSystem';
import {
  QUICK_START_TEMPLATES,
  type QuickStartTemplate,
} from '@/lib/quickStartTemplates';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  SharedValue,
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

// ─── XP System ────────────────────────────────────────────────────────────────




// ─── Mode definitions ─────────────────────────────────────────────────────────
interface GaugeMode {
  id: string; label: string; color: string;
  value: string; unit: string; subtitle: string;
}

const MODE_COLORS = ['#4a90e2', '#ff9500', '#ff3b30'] as const;
const TRAINING_SETS_TARGET = 20; // sets per day that fills the Training gauge

// ─── Recovery data ────────────────────────────────────────────────────────────
type Impact = 'positive' | 'neutral' | 'negative';

interface RecoveryIndicator {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconColor: string; label: string; value: string; note: string; impact: Impact;
}

const IMPACT_COLOR: Record<Impact, string> = { positive: '#3ecf8e', neutral: '#8a9bba', negative: '#ff7c7c' };
const IMPACT_ARROW: Record<Impact, string> = { positive: '↑', neutral: '→', negative: '↓' };

const TODAY_STR = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

// ─── GlowOrb ──────────────────────────────────────────────────────────────────
const SVG_SIZE = 270;
const CENTER   = SVG_SIZE / 2;
const GAUGE_R  = 124;
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_R;
const DEFAULT_GAUGE_PCTS = [0.74, 0.7133, 0.6667] as const;

const ORB_LAYERS: [number, number, number][] = [
  [110, 0.02, 0.08], [91, 0.04, 0.14], [73, 0.09, 0.24],
  [56,  0.18, 0.38], [40, 0.32, 0.58], [25, 0.65, 0.90],
];

const VEIN_PATHS = [
  `M ${CENTER} ${CENTER} C 145 125 158 93 168 79`,
  `M ${CENTER} ${CENTER} C 158 130 188 120 198 118`,
  `M ${CENTER} ${CENTER} C 155 148 182 158 191 168`,
  `M ${CENTER} ${CENTER} C 145 158 155 185 157 196`,
  `M ${CENTER} ${CENTER} C 118 150 100 178 98 188`,
  `M ${CENTER} ${CENTER} C 110 138 75 148 72 152`,
  `M ${CENTER} ${CENTER} C 112 122 87 98 82 98`,
  `M ${CENTER} ${CENTER} C 130 115 122 80 118 72`,
];
const BRANCH_PATHS = [
  'M 152 102 C 158 95 165 88 170 82',
  'M 165 153 C 175 148 186 142 192 136',
  'M 116 162 C 108 170 98 176 90 180',
  'M 108 116 C 100 108 94 100 90 92',
];

const GLOW_COLORS = ['#4a90e2', '#ff9500', '#ff3b30'] as const;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath   = Animated.createAnimatedComponent(Path);

function OrbLayer({ r, minOp, maxOp, breath, colorIdx }: {
  r: number; minOp: number; maxOp: number;
  breath: SharedValue<number>; colorIdx: SharedValue<number>;
}) {
  const ap = useAnimatedProps(() => ({
    fill: interpolateColor(colorIdx.value, [0, 1, 2], GLOW_COLORS),
    opacity: minOp + (maxOp - minOp) * breath.value,
  }));
  return <AnimatedCircle cx={CENTER} cy={CENTER} r={r} animatedProps={ap} />;
}

function VeinLine({ d, sw, maxOp, heartbeat, colorIdx }: {
  d: string; sw: number; maxOp: number;
  heartbeat: SharedValue<number>; colorIdx: SharedValue<number>;
}) {
  const ap = useAnimatedProps(() => ({
    stroke: interpolateColor(colorIdx.value, [0, 1, 2], GLOW_COLORS),
    opacity: 0.06 + (maxOp - 0.06) * heartbeat.value,
  }));
  return <AnimatedPath d={d} strokeWidth={sw} fill="none" strokeLinecap="round" animatedProps={ap} />;
}

function GaugeArcFill({ pct, colorIdx }: {
  pct: SharedValue<number>; colorIdx: SharedValue<number>;
}) {
  const ap = useAnimatedProps(() => ({
    stroke: interpolateColor(colorIdx.value, [0, 1, 2], GLOW_COLORS),
    strokeDashoffset: GAUGE_CIRCUMFERENCE * (1 - pct.value),
  }));
  return (
    <G transform={`rotate(-90, ${CENTER}, ${CENTER})`}>
      <AnimatedCircle
        cx={CENTER} cy={CENTER} r={GAUGE_R}
        fill="none" strokeWidth={2.5}
        strokeDasharray={GAUGE_CIRCUMFERENCE} strokeLinecap="round"
        animatedProps={ap}
      />
    </G>
  );
}

function GlowOrb({ modeIndex, gaugePcts = DEFAULT_GAUGE_PCTS, active = true }: {
  modeIndex: number;
  gaugePcts?: readonly number[];
  /** Pauses the looping animations (e.g. while the tab isn't visible) to save battery. */
  active?: boolean;
}) {
  const breath    = useSharedValue(0);
  const heartbeat = useSharedValue(0);
  const colorIdx  = useSharedValue(0);
  const gaugePct  = useSharedValue(gaugePcts[0]);

  useEffect(() => {
    if (!active) {
      cancelAnimation(breath);
      cancelAnimation(heartbeat);
      return;
    }
    breath.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2700, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 2700, easing: Easing.inOut(Easing.sin) }),
      ), -1, false,
    );
    heartbeat.value = withRepeat(
      withSequence(
        withTiming(1,    { duration: 600, easing: Easing.out(Easing.quad) }),
        withTiming(0.25, { duration: 400 }),
        withDelay(120, withTiming(0.65, { duration: 350, easing: Easing.out(Easing.quad) })),
        withTiming(0,    { duration: 700, easing: Easing.in(Easing.quad) }),
        withDelay(2200, withTiming(0, { duration: 10 })),
      ), -1, false,
    );
  }, [active]);

  useEffect(() => {
    colorIdx.value = withTiming(modeIndex, { duration: 700, easing: Easing.out(Easing.cubic) });
    gaugePct.value = withTiming(gaugePcts[modeIndex], { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [modeIndex, gaugePcts]);

  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1.0 + 0.045 * breath.value }],
  }));

  return (
    <Animated.View style={[{ width: SVG_SIZE, height: SVG_SIZE }, scaleStyle]}>
      <Svg width={SVG_SIZE} height={SVG_SIZE}>
        <Circle cx={CENTER} cy={CENTER} r={GAUGE_R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={2.5} />
        <GaugeArcFill pct={gaugePct} colorIdx={colorIdx} />
        {ORB_LAYERS.map(([r, minOp, maxOp], i) => (
          <OrbLayer key={i} r={r} minOp={minOp} maxOp={maxOp} breath={breath} colorIdx={colorIdx} />
        ))}
        {VEIN_PATHS.map((d, i) => (
          <VeinLine key={i} d={d} sw={1.2} maxOp={0.55} heartbeat={heartbeat} colorIdx={colorIdx} />
        ))}
        {BRANCH_PATHS.map((d, i) => (
          <VeinLine key={`b${i}`} d={d} sw={0.7} maxOp={0.32} heartbeat={heartbeat} colorIdx={colorIdx} />
        ))}
        <Circle cx={CENTER - 18} cy={CENTER - 20} r={5} fill="rgba(255,255,255,0.25)" />
      </Svg>
    </Animated.View>
  );
}

// ─── Fireworks Particles ──────────────────────────────────────────────────────
const PARTICLE_PALETTE = ['#ffd700', '#ff6b6b', '#4ecdc4', '#ffe66d', '#c084fc', '#ffffff'];
const NUM_PARTICLES = 14;

function Particle({ index, total, trigger, accentColor }: {
  index: number; total: number; trigger: number; accentColor: string;
}) {
  const angle = useRef(
    ((index / total) * 2 * Math.PI) - Math.PI / 2 + (index % 2 === 0 ? 0.28 : -0.28)
  ).current;
  const dist  = useRef(52 + (index % 5) * 14).current;
  const size  = useRef(3 + (index % 3) * 2).current;
  const color = useRef(
    index % 3 === 0 ? accentColor : PARTICLE_PALETTE[index % PARTICLE_PALETTE.length]
  ).current;

  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const op = useSharedValue(0);
  const sc = useSharedValue(0);

  useEffect(() => {
    if (trigger === 0) return;
    tx.value = 0; ty.value = 0; op.value = 0; sc.value = 0;
    tx.value = withTiming(dist * Math.cos(angle), { duration: 750, easing: Easing.out(Easing.quad) });
    ty.value = withTiming(dist * Math.sin(angle) - 18, { duration: 750, easing: Easing.out(Easing.quad) });
    sc.value = withTiming(1, { duration: 200 });
    op.value = withSequence(
      withTiming(1, { duration: 120 }),
      withDelay(380, withTiming(0, { duration: 350 })),
    );
  }, [trigger]);

  const style = useAnimatedStyle(() => ({
    opacity: op.value,
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: sc.value }],
  }));

  return (
    <Animated.View style={[
      { position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: color },
      style,
    ]} />
  );
}

function ParticleBurst({ trigger, accentColor }: { trigger: number; accentColor: string }) {
  return (
    <View style={pStyles.burst} pointerEvents="none">
      {Array.from({ length: NUM_PARTICLES }, (_, i) => (
        <Particle key={i} index={i} total={NUM_PARTICLES} trigger={trigger} accentColor={accentColor} />
      ))}
    </View>
  );
}

const pStyles = StyleSheet.create({
  burst: { position: 'absolute', alignSelf: 'center', top: '50%', width: 0, height: 0 },
});

// ─── Floating +XP Label ───────────────────────────────────────────────────────

function FloatingXPLabel({ trigger }: { trigger: number }) {
  const ty = useSharedValue(0);
  const op = useSharedValue(0);

  useEffect(() => {
    if (trigger === 0) return;
    ty.value = 0;
    op.value = 0;
    ty.value = withTiming(-85, { duration: 1100, easing: Easing.out(Easing.quad) });
    op.value = withSequence(
      withTiming(1, { duration: 120 }),
      withDelay(580, withTiming(0, { duration: 400 })),
    );
  }, [trigger]);

  const style = useAnimatedStyle(() => ({
    opacity: op.value,
    transform: [{ translateY: ty.value }],
  }));

  return (
    <Animated.View style={[fStyles.wrapper, style]} pointerEvents="none">
      <Text style={fStyles.label}>+100 XP</Text>
    </Animated.View>
  );
}

const fStyles = StyleSheet.create({
  wrapper: { position: 'absolute', alignSelf: 'center', top: '50%' },
  label: {
    fontSize: 19, fontWeight: '900', color: '#ffd700',
    textShadowColor: 'rgba(255,215,0,0.65)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
});

// ─── XP Bar ───────────────────────────────────────────────────────────────────

const SCREEN_W  = Dimensions.get('window').width;
// content padding 20 each side + card padding 16 each side = 72 total
const XP_BAR_W  = SCREEN_W - 72;

function XPBar({ totalXP }: { totalXP: number }) {
  const info = levelFromXP(totalXP);
  const rank = rankForLevel(info.level);
  const fill = useSharedValue(0);
  const isFirst = useRef(true);

  useEffect(() => {
    const target = info.progress * XP_BAR_W;
    if (isFirst.current) {
      fill.value = target;
      isFirst.current = false;
    } else {
      fill.value = withTiming(target, { duration: 700, easing: Easing.out(Easing.quad) });
    }
  }, [totalXP]);

  const fillStyle = useAnimatedStyle(() => ({ width: fill.value }));

  return (
    <View style={xpS.card}>
      <LinearGradient
        colors={['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.00)']}
        start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill} pointerEvents="none"
      />
      <View style={xpS.row}>
        <Text style={xpS.icon}>{rank.icon}</Text>
        <View>
          <Text style={xpS.title}>{rank.title}</Text>
          <Text style={xpS.level}>Level {info.level}</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Text style={xpS.counter}>{info.xpIn} / {info.xpNeeded} XP</Text>
      </View>
      <View style={xpS.track}>
        <Animated.View style={[xpS.fill, fillStyle]} />
      </View>
    </View>
  );
}

const xpS = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 18, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 16, marginBottom: 14, overflow: 'hidden',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
  },
  row:     { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 10 },
  icon:    { fontSize: 26 },
  title:   { fontSize: 14, fontWeight: '800', color: '#fff', letterSpacing: 0.4 },
  level:   { fontSize: 11, color: 'rgba(255,255,255,0.40)', marginTop: 1 },
  counter: { fontSize: 11, color: 'rgba(255,255,255,0.45)', fontWeight: '600' },
  track:   { height: 6, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' },
  fill: {
    height: 6, borderRadius: 3,
    backgroundColor: '#ffd700',
    shadowColor: '#ffd700', shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9, shadowRadius: 8,
  },
});

// ─── Level-Up Overlay ─────────────────────────────────────────────────────────

interface LevelUpInfo { level: number; rank: string; icon: string }

function LevelUpOverlay({ info, onDismiss }: { info: LevelUpInfo | null; onDismiss: () => void }) {
  const opacity = useSharedValue(0);
  const scale   = useSharedValue(0.78);

  useEffect(() => {
    if (!info) return;
    opacity.value = 0; scale.value = 0.78;
    opacity.value = withTiming(1, { duration: 320 });
    scale.value   = withSpring(1, { damping: 14, stiffness: 190 });
    const t = setTimeout(() => {
      opacity.value = withTiming(0, { duration: 450 }, (done) => {
        if (done) onDismiss();
      });
    }, 2600);
    return () => clearTimeout(t);
  }, [info]);

  const bgStyle  = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const boxStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  if (!info) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, luS.overlay, bgStyle]} pointerEvents="none">
      <Animated.View style={[luS.box, boxStyle]}>
        <Text style={luS.icon}>{info.icon}</Text>
        <Text style={luS.tag}>LEVEL UP!</Text>
        <Text style={luS.num}>Level {info.level}</Text>
        <Text style={luS.rank}>{info.rank}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const luS = StyleSheet.create({
  overlay: {
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(3, 8, 24, 0.90)', zIndex: 999,
  },
  box: {
    alignItems: 'center',
    backgroundColor: 'rgba(16, 30, 68, 0.95)',
    borderRadius: 30, borderWidth: 1.5,
    borderColor: 'rgba(255,215,0,0.50)',
    paddingVertical: 44, paddingHorizontal: 60,
    shadowColor: '#ffd700', shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35, shadowRadius: 40,
  },
  icon: { fontSize: 68, marginBottom: 12 },
  tag:  { fontSize: 12, fontWeight: '800', color: '#ffd700', letterSpacing: 3, marginBottom: 8 },
  num:  { fontSize: 52, fontWeight: '900', color: '#ffffff', lineHeight: 56 },
  rank: { fontSize: 20, fontWeight: '700', color: 'rgba(255,215,0,0.85)', marginTop: 4 },
});

// ─── Glass Card ───────────────────────────────────────────────────────────────

function GlassCard({ children, style }: { children: React.ReactNode; style?: object }) {
  return (
    <View style={[glassS.card, style]}>
      <LinearGradient
        colors={['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.00)']}
        start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill} pointerEvents="none"
      />
      {children}
    </View>
  );
}

const glassS = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 20, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 20, marginBottom: 14,
    overflow: 'hidden',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
  },
});

// ─── Recovery Breakdown ───────────────────────────────────────────────────────

function RecoveryBreakdown({ latestRecovery, proteinToday, proteinTarget, steps }: {
  latestRecovery: RecoveryLog | null;
  proteinToday:   number;
  proteinTarget:  number;
  steps:          number | null;
}) {
  const sleep = latestRecovery?.sleep_hours ?? null;
  const sleepText = sleep === null ? '--' : `${Math.floor(sleep)}h${sleep % 1 ? ` ${Math.round((sleep % 1) * 60)}m` : ''}`;
  const proteinPct = proteinTarget > 0 ? proteinToday / proteinTarget : 0;

  const indicators: RecoveryIndicator[] = [
    {
      icon: 'moon-outline', iconColor: '#7b8fd0', label: 'Sleep', value: sleepText,
      ...(sleep === null ? { note: 'Log it in your daily check-in', impact: 'neutral' as Impact }
        : sleep >= 8 ? { note: 'Helped your score', impact: 'positive' as Impact }
        : sleep >= 7 ? { note: 'Close to the 8h mark', impact: 'neutral' as Impact }
        : { note: 'Lowered your score', impact: 'negative' as Impact }),
    },
    {
      icon: 'barbell-outline', iconColor: '#5cb89a', label: 'Protein',
      value: `${proteinToday} / ${proteinTarget}g`,
      ...(proteinPct >= 1 ? { note: 'Target hit', impact: 'positive' as Impact }
        : proteinPct >= 0.8 ? { note: 'Almost on target', impact: 'neutral' as Impact }
        : { note: proteinToday === 0 ? 'Log your meals' : 'Room to improve', impact: 'negative' as Impact }),
    },
    {
      icon: 'walk-outline', iconColor: '#e09060', label: 'Steps',
      value: steps === null ? '--' : steps.toLocaleString(),
      ...(steps === null ? { note: 'Allow motion access to track', impact: 'neutral' as Impact }
        : steps >= STEPS_GOAL ? { note: 'Goal reached', impact: 'positive' as Impact }
        : steps >= STEPS_GOAL * 0.7 ? { note: 'Getting there', impact: 'neutral' as Impact }
        : { note: 'Room to improve', impact: 'negative' as Impact }),
    },
  ];

  const stepsPct = steps === null ? 0 : Math.min(steps / STEPS_GOAL, 1);

  return (
    <GlassCard>
      <Text style={styles.cardLabel}>WHAT AFFECTED YOUR SCORE</Text>
      {indicators.map((item, idx) => (
        <View
          key={item.label}
          style={[rStyles.row, idx < indicators.length - 1 && rStyles.rowBorder]}
        >
          <View style={[rStyles.iconBox, { backgroundColor: item.iconColor + '22' }]}>
            <Ionicons name={item.icon} size={18} color={item.iconColor} />
          </View>
          <View style={rStyles.rowContent}>
            <Text style={rStyles.rowLabel}>{item.label}</Text>
            <Text style={[rStyles.rowNote, { color: IMPACT_COLOR[item.impact] }]}>
              {IMPACT_ARROW[item.impact]}  {item.note}
            </Text>
          </View>
          <Text style={rStyles.rowValue}>{item.value}</Text>
        </View>
      ))}
      <View style={rStyles.stepsSection}>
        <View style={rStyles.stepsHeader}>
          <Text style={rStyles.stepsTitle}>Steps Today</Text>
          <Text>
            <Text style={rStyles.stepsHi}>{steps === null ? '--' : steps.toLocaleString()}</Text>
            <Text style={rStyles.stepsLo}> / {STEPS_GOAL.toLocaleString()}</Text>
          </Text>
        </View>
        <View style={rStyles.barBg}>
          <View style={[rStyles.barFill, { width: `${Math.round(stepsPct * 100)}%` }]} />
        </View>
        <Text style={rStyles.stepsNote}>
          {steps === null
            ? 'Step tracking needs motion access'
            : steps >= STEPS_GOAL
              ? 'Daily step goal reached'
              : `${(STEPS_GOAL - steps).toLocaleString()} more steps to hit your daily goal`}
        </Text>
      </View>
    </GlassCard>
  );
}

const rStyles = StyleSheet.create({
  row:       { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 12 },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.07)' },
  iconBox:   { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowContent: { flex: 1 },
  rowLabel:  { fontSize: 14, fontWeight: '600', color: '#c0cce8', marginBottom: 3 },
  rowNote:   { fontSize: 12, fontWeight: '500' },
  rowValue:  { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  stepsSection: {
    marginTop: 14, paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.08)',
  },
  stepsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 },
  stepsTitle: { fontSize: 12, color: 'rgba(255,255,255,0.30)', fontWeight: '600', letterSpacing: 0.5 },
  stepsHi:   { fontSize: 16, fontWeight: '700', color: '#ffffff' },
  stepsLo:   { fontSize: 13, color: 'rgba(255,255,255,0.30)' },
  barBg:     { height: 8, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 4, marginBottom: 7 },
  barFill:   { height: 8, backgroundColor: '#4a90e2', borderRadius: 4 },
  stepsNote: { fontSize: 11, color: 'rgba(255,255,255,0.22)' },
});

// ─── Workout Card Sheet ───────────────────────────────────────────────────────

const TODAY_WORKOUT_EXERCISES = [
  { exId: 'c1', name: 'Bench Press',            muscle: 'Chest',     prevWeight: '', prevReps: '', setCount: 4 },
  { exId: 'b1', name: 'Pull-Ups',               muscle: 'Back',      prevWeight: '', prevReps: '', setCount: 3 },
  { exId: 's1', name: 'Barbell Overhead Press', muscle: 'Shoulders', prevWeight: '', prevReps: '', setCount: 3 },
];

function WorkoutCardSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { userId }     = useAuth();
  const { loadTemplate, confirmStartNew } = useWorkout();
  const uid = userId ?? '';

  const ty = useSharedValue(700);
  const op = useSharedValue(0);
  const [mounted,    setMounted]    = useState(false);
  const [view,       setView]       = useState<'menu' | 'change' | 'kits'>('menu');
  const [templates,  setTemplates]  = useState<WorkoutTemplateWithExercises[]>([]);

  useEffect(() => { if (visible) setMounted(true); }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      ty.value = withSpring(0, { damping: 22, stiffness: 200 });
      op.value = withTiming(1, { duration: 200 });
    } else {
      ty.value = withTiming(700, { duration: 280, easing: Easing.in(Easing.cubic) });
      op.value = withTiming(0,   { duration: 260 });
      const t = setTimeout(() => { setMounted(false); setView('menu'); }, 300);
      return () => clearTimeout(t);
    }
  }, [visible, mounted]);

  useEffect(() => {
    if (view !== 'change' || !uid) return;
    fetchWorkoutTemplates(uid).then(setTemplates).catch(() => {});
  }, [view, uid]);

  const sheetStyle    = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: op.value }));

  const startThisWorkout = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    confirmStartNew(() => {
      loadTemplate(TODAY_WORKOUT_EXERCISES, 'Upper Body Strength', null);
      onClose();
      router.push('/workout');
    }, onClose);
  };

  const startKit = (tpl: QuickStartTemplate) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    confirmStartNew(() => launchKit(tpl), onClose);
  };

  const launchKit = (tpl: QuickStartTemplate) => {
    loadTemplate(
      tpl.exercises.map(ex => ({
        exId: ex.exId, name: ex.name, muscle: ex.muscle,
        prevWeight: '', prevReps: '', setCount: ex.sets,
      })),
      tpl.name, null,
    );
    onClose();
    router.push('/workout');
  };

  const startTemplate = (tpl: WorkoutTemplateWithExercises) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    confirmStartNew(() => launchTemplate(tpl), onClose);
  };

  const launchTemplate = (tpl: WorkoutTemplateWithExercises) => {
    loadTemplate(
      tpl.exercises.map(ex => ({
        exId: ex.exercise_id, name: ex.name, muscle: ex.muscle,
        prevWeight: String(ex.prev_weight ?? ''), prevReps: String(ex.prev_reps ?? ''),
        unilateral: ex.unilateral,
        setCount: 1,
      })),
      tpl.name, tpl.id,
    );
    onClose();
    router.push('/workout');
  };

  const startNew = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onClose();
    router.push('/workout');
  };

  if (!mounted) return null;

  const headerTitle =
    view === 'change' ? 'Change Workout' :
    view === 'kits'   ? 'Free Kits'      :
                        "Today's Workout";

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[wcsS.backdrop, backdropStyle]} />
        </TouchableWithoutFeedback>

        <Animated.View style={[wcsS.sheet, sheetStyle]}>
          <View style={wcsS.handle} />

          {/* Header */}
          <View style={wcsS.headerRow}>
            {view !== 'menu' ? (
              <Pressable onPress={() => setView('menu')} style={wcsS.navBtn} hitSlop={8}>
                <Ionicons name="chevron-back" size={20} color="rgba(255,255,255,0.50)" />
              </Pressable>
            ) : (
              <View style={wcsS.navBtn} />
            )}
            <Text style={wcsS.headerTitle}>{headerTitle}</Text>
            <Pressable onPress={onClose} style={wcsS.navBtn}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.50)" />
            </Pressable>
          </View>

          {/* ── Main menu ── */}
          {view === 'menu' && (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={wcsS.body}>
              <Pressable
                style={({ pressed }) => [wcsS.row, wcsS.rowPrimary, pressed && { opacity: 0.75 }]}
                onPress={startThisWorkout}
              >
                <View style={[wcsS.iconBox, { backgroundColor: 'rgba(74,144,226,0.25)' }]}>
                  <Ionicons name="play-circle-outline" size={22} color="#4a90e2" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={wcsS.rowTitle}>Start This Workout</Text>
                  <Text style={wcsS.rowSub}>Begin Upper Body Strength now</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="rgba(74,144,226,0.50)" />
              </Pressable>

              <Pressable
                style={({ pressed }) => [wcsS.row, pressed && { opacity: 0.75 }]}
                onPress={() => setView('change')}
              >
                <View style={[wcsS.iconBox, { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
                  <Ionicons name="swap-horizontal-outline" size={22} color="rgba(255,255,255,0.65)" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={wcsS.rowTitle}>Change Workout</Text>
                  <Text style={wcsS.rowSub}>Swap to a saved template or free kit</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.22)" />
              </Pressable>

              <Pressable
                style={({ pressed }) => [wcsS.row, pressed && { opacity: 0.75 }]}
                onPress={() => setView('kits')}
              >
                <View style={[wcsS.iconBox, { backgroundColor: 'rgba(62,207,142,0.15)' }]}>
                  <Ionicons name="flash-outline" size={22} color="#3ecf8e" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={wcsS.rowTitle}>Start Free Kit</Text>
                  <Text style={wcsS.rowSub}>Chest, Back, Shoulders, or Legs</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.22)" />
              </Pressable>

              <Pressable
                style={({ pressed }) => [wcsS.row, pressed && { opacity: 0.75 }]}
                onPress={startNew}
              >
                <View style={[wcsS.iconBox, { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
                  <Ionicons name="add-circle-outline" size={22} color="rgba(255,255,255,0.65)" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={wcsS.rowTitle}>Start New Workout</Text>
                  <Text style={wcsS.rowSub}>Open a blank workout session</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.22)" />
              </Pressable>
            </ScrollView>
          )}

          {/* ── Free kits ── */}
          {view === 'kits' && (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={wcsS.body}>
              {QUICK_START_TEMPLATES.map(tpl => (
                <Pressable
                  key={tpl.id}
                  style={({ pressed }) => [wcsS.row, pressed && { opacity: 0.75 }]}
                  onPress={() => startKit(tpl)}
                >
                  <View style={[wcsS.iconBox, { backgroundColor: tpl.color + '22' }]}>
                    <Ionicons name={tpl.icon as any} size={18} color={tpl.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={wcsS.rowTitle}>{tpl.name}</Text>
                    <Text style={wcsS.rowSub}>{tpl.exercises.length} exercises · {tpl.duration}</Text>
                  </View>
                  <Ionicons name="play-circle" size={28} color={tpl.color} />
                </Pressable>
              ))}
            </ScrollView>
          )}

          {/* ── Change workout ── */}
          {view === 'change' && (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={wcsS.body}>
              {templates.length > 0 && (
                <>
                  <Text style={wcsS.sectionLabel}>MY WORKOUTS</Text>
                  {templates.map(tpl => (
                    <Pressable
                      key={tpl.id}
                      style={({ pressed }) => [wcsS.row, pressed && { opacity: 0.75 }]}
                      onPress={() => startTemplate(tpl)}
                    >
                      <View style={[wcsS.iconBox, { backgroundColor: 'rgba(74,144,226,0.18)' }]}>
                        <Ionicons name="barbell-outline" size={18} color="#4a90e2" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={wcsS.rowTitle}>{tpl.name}</Text>
                        <Text style={wcsS.rowSub}>{tpl.exercises.length} exercises</Text>
                      </View>
                      <Ionicons name="play-circle" size={28} color="#4a90e2" />
                    </Pressable>
                  ))}
                  <View style={wcsS.divider} />
                </>
              )}
              <Text style={wcsS.sectionLabel}>FREE KITS</Text>
              {QUICK_START_TEMPLATES.map(tpl => (
                <Pressable
                  key={tpl.id}
                  style={({ pressed }) => [wcsS.row, pressed && { opacity: 0.75 }]}
                  onPress={() => startKit(tpl)}
                >
                  <View style={[wcsS.iconBox, { backgroundColor: tpl.color + '22' }]}>
                    <Ionicons name={tpl.icon as any} size={18} color={tpl.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={wcsS.rowTitle}>{tpl.name}</Text>
                    <Text style={wcsS.rowSub}>{tpl.exercises.length} exercises · {tpl.duration}</Text>
                  </View>
                  <Ionicons name="play-circle" size={28} color={tpl.color} />
                </Pressable>
              ))}
            </ScrollView>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const wcsS = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(4,8,20,0.97)',
    borderTopLeftRadius: 26, borderTopRightRadius: 26,
    borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 20, paddingBottom: 48,
    maxHeight: '85%',
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.7, shadowRadius: 28,
  },
  handle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignSelf: 'center', marginTop: 12, marginBottom: 4,
  },
  headerRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  navBtn: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#ffffff' },
  body:        { paddingTop: 8, paddingBottom: 20 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  rowPrimary: { /* highlighted by icon bg only */ },
  iconBox:    { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rowTitle:   { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  rowSub:     { fontSize: 12, color: 'rgba(255,255,255,0.40)', marginTop: 2 },
  sectionLabel: {
    fontSize: 10, fontWeight: '700',
    color: 'rgba(255,255,255,0.28)',
    letterSpacing: 1.4, marginBottom: 6, marginTop: 12,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginVertical: 12,
  },
});

// ─── Home Screen ──────────────────────────────────────────────────────────────

const GOAL_SOURCES = ['recovery', 'nutrition', 'training'] as const;

/** Storage key for today's completed goals — one per user per local calendar day. */
function goalsKey(uid: string): string {
  const d = new Date();
  return `redy_goals_${uid}_${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export default function HomeScreen() {
  const { userId, session } = useAuth();
  const { endWorkout } = useWorkout();
  const uid = userId ?? '';

  const [modeIndex,       setModeIndex]       = useState(0);
  const [unitSystem,      setUnitSystem]      = useState<UnitSystem>('imperial');
  const [currentWeight,   setCurrentWeight]   = useState('182');
  const [goalWeight,      setGoalWeight]      = useState('170');
  const [totalXP,         setTotalXP]         = useState(0);
  const [pillarDone,      setPillarDone]      = useState([false, false, false]);
  const [burstTriggers,   setBurstTriggers]   = useState([0, 0, 0]);
  const [levelUpInfo,     setLevelUpInfo]     = useState<LevelUpInfo | null>(null);
  const [recoveryScore,   setRecoveryScore]   = useState<number | null>(null);
  const [kcalToday,       setKcalToday]       = useState<number | null>(null);
  const [weightSaveStatus,    setWeightSaveStatus]    = useState<ToastStatus>(null);
  const [workoutSheetVisible, setWorkoutSheetVisible] = useState(false);

  // Shared history (targets, today's sets/protein, latest check-in) + phone step count
  const { data: progress } = useProgress();
  const targets   = progress?.targets ?? DEFAULT_TARGETS;
  const setsToday = progress?.today.sets ?? 0;
  const { steps } = useStepsToday();

  // User initials for avatar
  const userInitial = session?.user?.email?.[0]?.toUpperCase() ?? '?';

  // ── Dynamic modes (values update once Supabase data loads) ────────────────
  const modes = useMemo((): GaugeMode[] => [
    {
      id: 'recovery', label: 'RECOVERY', color: '#4a90e2',
      value:    recoveryScore !== null ? String(recoveryScore) : '--',
      unit:     '/ 10',
      subtitle: recoveryScore !== null
        ? recoveryScore >= 8 ? 'Excellent · Peak performance ready'
          : recoveryScore >= 6 ? 'Good · Ready to perform'
          : 'Low · Consider lighter training'
        : 'Complete your daily check-in',
    },
    {
      id: 'nutrition', label: 'NUTRITION', color: '#ff9500',
      value:    kcalToday !== null ? kcalToday.toLocaleString() : '--',
      unit:     'cal',
      subtitle: kcalToday !== null
        ? `${Math.round(kcalToday / targets.kcal * 100)}% of ${targets.kcal.toLocaleString()} cal target`
        : 'Log your meals today',
    },
    {
      id: 'training', label: 'TRAINING', color: '#ff3b30',
      value: setsToday > 0 ? String(setsToday) : '--', unit: 'sets',
      subtitle: setsToday > 0
        ? `${setsToday} set${setsToday === 1 ? '' : 's'} logged today`
        : 'Start a workout to track',
    },
  ], [recoveryScore, kcalToday, targets.kcal, setsToday]);

  const gaugePcts = useMemo(() => [
    recoveryScore !== null ? Math.min(recoveryScore / 10, 1) : DEFAULT_GAUGE_PCTS[0],
    kcalToday     !== null ? Math.min(kcalToday / targets.kcal, 1) : DEFAULT_GAUGE_PCTS[1],
    setsToday > 0 ? Math.min(setsToday / TRAINING_SETS_TARGET, 1) : DEFAULT_GAUGE_PCTS[2],
  ], [recoveryScore, kcalToday, targets.kcal, setsToday]);

  const mode = modes[modeIndex];

  const isFocused = useIsFocused();

  // ── Restore today's completed goals (so XP can't be claimed twice) ────────
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    AsyncStorage.getItem(goalsKey(uid))
      .then(raw => setPillarDone(raw ? JSON.parse(raw) : [false, false, false]))
      .catch(() => {});
  }, [uid]));

  // ── Load live data whenever the screen comes into view ───────────────────
  const unitLoadedRef = useRef(false);
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    void refreshProgress(uid);
    let cancelled = false;
    (async () => {
      try {
        const [profile, recovery, xp, foodLogs] = await Promise.all([
          fetchProfile(uid),
          fetchLatestRecoveryLog(uid),
          fetchTotalXP(uid),
          fetchTodayFoodLogs(uid),
        ]);
        if (cancelled) return;
        if (profile?.unit_system)    setUnitSystem(profile.unit_system as UnitSystem);
        const sys = (profile?.unit_system ?? 'imperial') as UnitSystem;
        // Only fill the weight fields on first load so a refresh never overwrites typing
        if (!unitLoadedRef.current) {
          if (profile?.current_weight) setCurrentWeight(String(sys === 'metric' ? lbsToKg(profile.current_weight) : profile.current_weight));
          if (profile?.goal_weight)    setGoalWeight(String(sys === 'metric' ? lbsToKg(profile.goal_weight) : profile.goal_weight));
          unitLoadedRef.current = true;
        }
        if (recovery)                setRecoveryScore(recovery.score);
        setTotalXP(prev => Math.max(prev, xp));
        setKcalToday(foodLogs.length > 0 ? foodLogs.reduce((s, f) => s + f.calories, 0) : null);
      } catch { /* network error — keep current display values */ }
    })();
    return () => { cancelled = true; };
  }, [uid]));

  const cycleMode = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setModeIndex(i => (i + 1) % 3);
  }, []);

  const selectMode = useCallback((index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setModeIndex(index);
  }, []);

  const handleCompleteGoal = useCallback((idx: number) => {
    if (pillarDone[idx]) return; // already claimed today
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const newXP  = totalXP + 100;
    const oldLev = levelFromXP(totalXP).level;
    const newLev = levelFromXP(newXP).level;

    setPillarDone(prev => {
      const n = [...prev]; n[idx] = true;
      if (uid) AsyncStorage.setItem(goalsKey(uid), JSON.stringify(n)).catch(() => {});
      return n;
    });
    setTotalXP(newXP);
    setBurstTriggers(prev => { const n = [...prev]; n[idx]++; return n; });

    if (newLev > oldLev) {
      const rank = rankForLevel(newLev);
      setLevelUpInfo({ level: newLev, rank: rank.title, icon: rank.icon });
    }

    // Persist XP in background
    if (uid) insertXPLog({ user_id: uid, amount: 100, source: `goal_${GOAL_SOURCES[idx]}` }).catch(() => {});
  }, [totalXP, uid, pillarDone]);

  // ── Inline weight save ────────────────────────────────────────────────────
  const handleWeightBlur = useCallback(async (field: 'current' | 'goal') => {
    const raw = field === 'current' ? currentWeight : goalWeight;
    const num = parseFloat(raw);
    if (isNaN(num) || num <= 0) return;
    const lbs = unitSystem === 'metric' ? kgToLbs(num) : num;
    if (!uid) return;
    setWeightSaveStatus('saving');
    try {
      if (field === 'current') await logWeight(uid, lbs);
      else await upsertProfile({ id: uid, goal_weight: lbs });
      void refreshProgress(uid);
      setWeightSaveStatus('saved');
    } catch {
      setWeightSaveStatus('error');
    } finally {
      setTimeout(() => setWeightSaveStatus(null), 2000);
    }
  }, [currentWeight, goalWeight, unitSystem, uid]);

  return (
    <View style={styles.root}>
      <AppBackground />
      <KeyboardDoneBar />

      {/* Level-up full-screen flash */}
      <LevelUpOverlay info={levelUpInfo} onDismiss={() => setLevelUpInfo(null)} />

      <WorkoutCardSheet
        visible={workoutSheetVisible}
        onClose={() => setWorkoutSheetVisible(false)}
      />

      <SafeAreaView style={styles.safe}>

        {/* ── Header — pinned above scroll ─────────────────────────────────── */}
        <View style={styles.header}>
          <View>
            <Text style={styles.appName}>Redy</Text>
            <Text style={styles.dateText}>{TODAY_STR}</Text>
          </View>
          <Pressable
            style={({ pressed }) => [styles.avatar, pressed && { opacity: 0.75 }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              Alert.alert(
                'Sign Out',
                'Are you sure you want to sign out?',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Sign Out', style: 'destructive',
                    onPress: async () => {
                      await AsyncStorage.multiRemove([
                        'onboardingComplete',
                        'redy_food_favorites',
                        'redy_recent_foods',
                      ]);
                      endWorkout(); // don't carry an unfinished workout into another account
                      resetProgress();
                      await supabase.auth.signOut();
                      // _layout.tsx auth listener handles redirect to /login
                    },
                  },
                ],
              );
            }}
          >
            <Text style={styles.avatarText}>{userInitial}</Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── XP Bar ─────────────────────────────────────────────────────── */}
          <XPBar totalXP={totalXP} />

          {/* ── Orb card ────────────────────────────────────────────────────── */}
          <View style={styles.gaugeCard}>
            {/* Glass gradient overlay */}
            <LinearGradient
              colors={['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.00)']}
              start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFill} pointerEvents="none"
            />

            <Pressable
              onPress={cycleMode}
              style={({ pressed }) => [pressed && { opacity: 0.88 }]}
            >
              <GlowOrb modeIndex={modeIndex} gaugePcts={gaugePcts} active={isFocused} />
              <View style={styles.scoreBlock}>
                <Text style={[styles.scoreValue, { color: mode.color }]}>{mode.value}</Text>
                <Text style={styles.scoreUnit}>{mode.unit}</Text>
              </View>
              <Text style={[styles.scoreSub, { color: mode.color + 'cc' }]}>{mode.subtitle}</Text>
            </Pressable>

            {/* Mode selector pills */}
            <View style={styles.modeRow}>
              {modes.map((m, i) => (
                <Pressable
                  key={m.id}
                  onPress={() => selectMode(i)}
                  style={({ pressed }) => [
                    styles.modePill,
                    i === modeIndex
                      ? { backgroundColor: m.color + '30', borderColor: m.color + '85', borderWidth: 1.5 }
                      : { backgroundColor: m.color + '12', borderColor: 'rgba(255,255,255,0.13)', borderWidth: 1 },
                    pressed && { opacity: 0.60 },
                  ]}
                >
                  <Text style={[styles.modePillText, { color: i === modeIndex ? m.color : m.color + '70' }]}>
                    {m.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* ── Complete Goal button ──────────────────────────────────────── */}
            <View style={styles.goalRow}>
              {!pillarDone[modeIndex] ? (
                <View style={styles.goalBtnWrap}>
                  <Pressable
                    onPress={() => handleCompleteGoal(modeIndex)}
                    style={({ pressed }) => [
                      styles.goalBtn,
                      { borderColor: mode.color + '65' },
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <Text style={[styles.goalBtnLabel, { color: mode.color }]}>✓  Complete Goal</Text>
                    <View style={[styles.goalXpChip, { backgroundColor: mode.color + '28' }]}>
                      <Text style={[styles.goalXpText, { color: mode.color }]}>+100 XP</Text>
                    </View>
                  </Pressable>
                  {/* Fireworks burst centred on button */}
                  <ParticleBurst trigger={burstTriggers[modeIndex]} accentColor={mode.color} />
                  {/* Floating XP text */}
                  <FloatingXPLabel trigger={burstTriggers[modeIndex]} />
                </View>
              ) : (
                <View style={styles.goalDone}>
                  <Text style={[styles.goalDoneText, { color: mode.color }]}>✓  Goal Complete!</Text>
                </View>
              )}
            </View>

            <Text style={styles.tapHint}>TAP ORB TO CYCLE · TAP PILL TO SELECT</Text>
          </View>

          {/* ── Recovery breakdown (Recovery mode only) ─────────────────────── */}
          {modeIndex === 0 && (
            <RecoveryBreakdown
              latestRecovery={progress?.today.latestRecovery ?? null}
              proteinToday={progress?.today.protein ?? 0}
              proteinTarget={targets.protein}
              steps={steps}
            />
          )}

          {/* ── Profile stats ────────────────────────────────────────────────── */}
          <GlassCard>
            <Text style={styles.cardLabel}>MY STATS</Text>
            <View style={sStyles.row}>
              <View style={sStyles.field}>
                <Text style={sStyles.fieldLabel}>Current Weight</Text>
                <View style={sStyles.inputRow}>
                  <TextInput
                    style={sStyles.input}
                    value={currentWeight}
                    onChangeText={setCurrentWeight}
                    onEndEditing={() => handleWeightBlur('current')}
                    keyboardType="decimal-pad"
                    inputAccessoryViewID={DONE_BAR_ID}
                    placeholderTextColor="rgba(255,255,255,0.20)"
                    selectionColor="#4a90e2"
                    returnKeyType="done"
                  />
                  <Text style={sStyles.unit}>{weightLabel(unitSystem)}</Text>
                </View>
                <View style={sStyles.underline} />
              </View>
              <View style={sStyles.divider} />
              <View style={sStyles.field}>
                <Text style={sStyles.fieldLabel}>Goal Weight</Text>
                <View style={sStyles.inputRow}>
                  <TextInput
                    style={sStyles.input}
                    value={goalWeight}
                    onChangeText={setGoalWeight}
                    onEndEditing={() => handleWeightBlur('goal')}
                    keyboardType="decimal-pad"
                    inputAccessoryViewID={DONE_BAR_ID}
                    placeholderTextColor="rgba(255,255,255,0.20)"
                    selectionColor="#4a90e2"
                    returnKeyType="done"
                  />
                  <Text style={sStyles.unit}>{weightLabel(unitSystem)}</Text>
                </View>
                <View style={sStyles.underline} />
              </View>
            </View>
            <SaveToast status={weightSaveStatus} />
          </GlassCard>

          {/* ── Nutrition macros ─────────────────────────────────────────────── */}
          <GlassCard>
            <Text style={styles.cardLabel}>NUTRITION TODAY</Text>
            <View style={styles.macroRow}>
              {[
                { label: 'Calories', value: '2,140' },
                { label: 'Protein',  value: '178g'  },
                { label: 'Carbs',    value: '210g'  },
                { label: 'Fat',      value: '62g'   },
              ].map(item => (
                <View key={item.label} style={styles.macroItem}>
                  <Text style={styles.macroValue}>{item.value}</Text>
                  <Text style={styles.macroLabel}>{item.label}</Text>
                </View>
              ))}
            </View>
            <View style={styles.barBg}>
              <View style={[styles.barFill, { width: '71%', backgroundColor: '#ff9500' }]} />
            </View>
            <Text style={styles.cardSubtext}>2,140 / 3,000 cal target</Text>
          </GlassCard>

          {/* ── Workout card ─────────────────────────────────────────────────── */}
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setWorkoutSheetVisible(true);
            }}
            style={({ pressed }) => [glassS.card, pressed && { opacity: 0.88 }]}
          >
            <LinearGradient
              colors={['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.00)']}
              start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFill} pointerEvents="none"
            />
            <Text style={styles.cardLabel}>TODAY'S WORKOUT</Text>
            <Text style={styles.workoutTitle}>Upper Body Strength</Text>
            <View style={styles.badgeRow}>
              {[
                { text: '45 min',      accent: false },
                { text: '6 exercises', accent: false },
                { text: 'Moderate',    accent: true  },
              ].map(b => (
                <View key={b.text} style={[styles.badge, b.accent && styles.badgeAccent]}>
                  <Text style={[styles.badgeText, b.accent && styles.badgeTextAccent]}>{b.text}</Text>
                </View>
              ))}
            </View>
            <View style={styles.exerciseList}>
              {['Bench Press  4×8', 'Pull-Ups  3×10', 'Overhead Press  3×10'].map(ex => (
                <View key={ex} style={styles.exerciseRow}>
                  <View style={[styles.exerciseDot, { backgroundColor: '#4a90e2' }]} />
                  <Text style={styles.exerciseText}>{ex}</Text>
                </View>
              ))}
            </View>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setWorkoutSheetVisible(true);
              }}
              style={({ pressed }) => [styles.startButton, pressed && { opacity: 0.82 }]}
            >
              <Text style={styles.startButtonText}>Start Workout</Text>
            </Pressable>
          </Pressable>

        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// ─── Shared styles ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root:    { flex: 1 },
  safe:    { flex: 1, backgroundColor: 'transparent' },
  scroll:  { flex: 1 },
  content: { padding: 20, paddingBottom: 130 },

  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14,
  },
  appName:   { fontSize: 28, fontWeight: '800', color: '#ffffff', letterSpacing: 1 },
  dateText:  { fontSize: 13, color: 'rgba(255,255,255,0.32)', marginTop: 2 },
  avatar: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(74,144,226,0.80)',
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 16 },

  // Orb card (glass)
  gaugeCard: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 24, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingTop: 16, paddingBottom: 20, paddingHorizontal: 16,
    marginBottom: 14, alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
  },

  scoreBlock: {
    flexDirection: 'row', alignItems: 'baseline',
    justifyContent: 'center', marginTop: 4, gap: 6,
  },
  scoreValue: { fontSize: 48, fontWeight: '800', lineHeight: 52 },
  scoreUnit:  { fontSize: 15, color: 'rgba(255,255,255,0.32)' },
  scoreSub:   { fontSize: 13, fontWeight: '500', textAlign: 'center', marginTop: 4 },

  // Mode pills
  modeRow:      { flexDirection: 'row', gap: 8, marginTop: 20, width: '100%' },
  modePill:     { flex: 1, paddingVertical: 9, borderRadius: 20, alignItems: 'center' },
  modePillText: { fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },

  // Complete Goal
  goalRow:     { marginTop: 16, width: '100%', alignItems: 'center' },
  goalBtnWrap: { width: '100%', alignItems: 'center' },
  goalBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderWidth: 1, borderRadius: 14,
    paddingVertical: 12, paddingHorizontal: 22,
  },
  goalBtnLabel: { fontSize: 14, fontWeight: '700', letterSpacing: 0.2 },
  goalXpChip:   { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3 },
  goalXpText:   { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  goalDone:     { paddingVertical: 10 },
  goalDoneText: { fontSize: 14, fontWeight: '700' },

  tapHint: {
    textAlign: 'center', fontSize: 9, color: 'rgba(255,255,255,0.13)',
    letterSpacing: 1.4, marginTop: 12, fontWeight: '600',
  },

  // Generic card label
  cardLabel:   { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.28)', letterSpacing: 1.5, marginBottom: 14 },
  cardSubtext: { fontSize: 12, color: 'rgba(255,255,255,0.25)', marginTop: 8 },

  // Nutrition
  macroRow:   { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  macroItem:  { alignItems: 'center' },
  macroValue: { fontSize: 20, fontWeight: '700', color: '#ffffff' },
  macroLabel: { fontSize: 11, color: 'rgba(255,255,255,0.28)', marginTop: 2 },
  barBg:      { height: 5, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 3 },
  barFill:    { height: 5, borderRadius: 3 },

  // Workout
  workoutTitle:    { fontSize: 20, fontWeight: '700', color: '#ffffff', marginBottom: 12 },
  badgeRow:        { flexDirection: 'row', gap: 8, marginBottom: 18 },
  badge:           { paddingHorizontal: 10, paddingVertical: 4, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  badgeAccent:     { backgroundColor: 'rgba(74,144,226,0.18)', borderColor: 'rgba(74,144,226,0.38)' },
  badgeText:       { fontSize: 12, color: 'rgba(255,255,255,0.38)' },
  badgeTextAccent: { color: '#4a90e2' },
  exerciseList:    { gap: 10, marginBottom: 20 },
  exerciseRow:     { flexDirection: 'row', alignItems: 'center', gap: 10 },
  exerciseDot:     { width: 6, height: 6, borderRadius: 3 },
  exerciseText:    { fontSize: 14, color: 'rgba(255,255,255,0.72)' },
  startButton: {
    backgroundColor: 'rgba(74,144,226,0.82)',
    borderRadius: 12, borderWidth: 1,
    borderColor: 'rgba(74,144,226,0.55)',
    paddingVertical: 14, alignItems: 'center',
  },
  startButtonText: { color: '#ffffff', fontSize: 15, fontWeight: '700', letterSpacing: 0.5 },
});

// ─── Profile stats styles ─────────────────────────────────────────────────────
const sStyles = StyleSheet.create({
  row:        { flexDirection: 'row', alignItems: 'flex-start' },
  field:      { flex: 1, paddingHorizontal: 6 },
  fieldLabel: { fontSize: 11, color: 'rgba(255,255,255,0.28)', marginBottom: 8, letterSpacing: 0.4 },
  inputRow:   { flexDirection: 'row', alignItems: 'baseline' },
  input:      { fontSize: 32, fontWeight: '700', color: '#ffffff', flex: 1, padding: 0 },
  unit:       { fontSize: 14, color: 'rgba(255,255,255,0.28)', marginLeft: 5 },
  underline:  { height: 1, backgroundColor: 'rgba(255,255,255,0.08)', marginTop: 10 },
  divider: {
    width: 1, height: 56,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignSelf: 'center',
  },
});
