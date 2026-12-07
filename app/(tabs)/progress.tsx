import { levelFromXP, rankForLevel } from '@/lib/xp';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { AppBackground } from '@/components/AppBackground';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient as SvgGradient, Path, Polyline, Stop } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import Reanimated, {
  Easing as REasing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  BadgeCategory,
  BadgeState,
  type Tier,
  CATEGORY_COLOR,
  CATEGORY_ICON,
  EMPTY_STATS,
  TIER_COLOR,
  TIER_GLOW,
  badgeCount,
  computeBadges,
  formatProgress,
  recentBadges,
} from '@/lib/achievements';
import { useAuth } from '@/lib/authContext';
import { WrappedEntryCard } from '@/components/WrappedEntryCard';
import {
  pillarAverages,
  refreshProgress,
  useProgress,
  weightSeries,
  type Range,
} from '@/lib/progressData';
import { useFocusEffect } from 'expo-router';

const { width: SCREEN_W } = Dimensions.get('window');
const GRID_PAD   = 20;
const GRID_GAP   = 10;
const CELL_W     = Math.floor((SCREEN_W - GRID_PAD * 2 - GRID_GAP * 2) / 3);

// ─── XP System ────────────────────────────────────────────────────────────────




// ─── Constants ────────────────────────────────────────────────────────────────

const RANGES: Range[] = ['Week', 'Month', '3M', 'Year'];

const CATEGORIES: ('All' | BadgeCategory)[] = ['All', 'Strength', 'Cardio', 'Consistency', 'Nutrition', 'Recovery', 'XP'];

// ─── Weight Chart ─────────────────────────────────────────────────────────────

const TIER_ORDER: Tier[] = ['Bronze', 'Silver', 'Gold', 'Legendary'];
const CHART_H = 140, CHART_PAD_V = 16, CHART_PAD_LEFT = 4;

function WeightChart({ data, goal }: { data: { label: string; value: number }[]; goal: number | null }) {
  const values = data.map(d => d.value);
  const min = Math.min(...values, ...(goal ? [goal] : [])) - 1;
  const max = Math.max(...values, ...(goal ? [goal] : [])) + 1;
  const range = max - min || 1;
  const toY = (v: number) => CHART_PAD_V + (1 - (v - min) / range) * (CHART_H - CHART_PAD_V * 2);
  return (
    <View style={wcS.wrap}>
      <Svg width="100%" height={CHART_H} viewBox={`0 0 320 ${CHART_H}`} preserveAspectRatio="none">
        <Defs>
          <SvgGradient id="lineGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#4a90e2" stopOpacity="0.28" />
            <Stop offset="1" stopColor="#4a90e2" stopOpacity="0.01" />
          </SvgGradient>
        </Defs>
        {goal ? (
          <Line x1={CHART_PAD_LEFT} y1={toY(goal)} x2={320} y2={toY(goal)}
            stroke="#3ecf8e" strokeWidth={1} strokeDasharray="5,4" opacity={0.55} />
        ) : null}
        {data.length > 1 && (() => {
          const step = (320 - CHART_PAD_LEFT) / (data.length - 1);
          const pts  = data.map((d, i) => `${CHART_PAD_LEFT + i * step},${toY(d.value)}`).join(' ');
          const last = data.length - 1;
          const fillD = `M ${CHART_PAD_LEFT},${CHART_H} L ${CHART_PAD_LEFT},${toY(data[0].value)} ${pts} L ${CHART_PAD_LEFT + last * step},${CHART_H} Z`;
          return <Path d={fillD} fill="url(#lineGrad)" />;
        })()}
        {data.length > 1 && (() => {
          const step = (320 - CHART_PAD_LEFT) / (data.length - 1);
          const pts  = data.map((d, i) => `${CHART_PAD_LEFT + i * step},${toY(d.value)}`).join(' ');
          return <Polyline points={pts} fill="none" stroke="#4a90e2" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />;
        })()}
        {data.map((d, i) => {
          const step = (320 - CHART_PAD_LEFT) / Math.max(data.length - 1, 1);
          const x = CHART_PAD_LEFT + i * step, y = toY(d.value), isLast = i === data.length - 1;
          return <Circle key={i} cx={x} cy={y} r={isLast ? 4 : 2.5}
            fill={isLast ? '#4a90e2' : '#ffffff'} stroke={isLast ? '#ffffff' : '#4a90e2'}
            strokeWidth={isLast ? 2 : 1} opacity={isLast ? 1 : 0.65} />;
        })}
      </Svg>
      <View style={wcS.xAxis}>
        {data.map((d, i) => (
          <Text key={i} style={[wcS.xLabel, i === data.length - 1 && wcS.xLabelActive]}>{d.label}</Text>
        ))}
      </View>
      {goal ? (
        <View style={wcS.goalLabelRow}>
          <View style={wcS.goalDot} />
          <Text style={wcS.goalLabelText}>Goal: {goal} lbs</Text>
        </View>
      ) : null}
    </View>
  );
}

const wcS = StyleSheet.create({
  wrap:  { gap: 4 },
  xAxis: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, marginTop: 4 },
  xLabel:       { fontSize: 10, color: 'rgba(255,255,255,0.50)', fontWeight: '600', textAlign: 'center', flex: 1 },
  xLabelActive: { color: '#4a90e2', fontWeight: '800' },
  goalLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  goalDot:      { width: 8, height: 2, backgroundColor: '#3ecf8e', borderRadius: 1 },
  goalLabelText: { fontSize: 11, color: '#3ecf8e', fontWeight: '600' },
});

// ─── Streak Card ──────────────────────────────────────────────────────────────

function StreakCard({ label, days, icon, color }: { label: string; days: number; icon: string; color: string }) {
  return (
    <View style={[stS.card, { borderColor: color + '30' }]}>
      <LinearGradient colors={[color + '18', 'rgba(0,0,0,0.00)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Text style={stS.icon}>{icon}</Text>
      <Text style={[stS.days, { color }]}>{days}</Text>
      <Text style={stS.unit}>days</Text>
      <Text style={stS.label}>{label}</Text>
    </View>
  );
}

const stS = StyleSheet.create({
  card:  { flex: 1, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 18, borderWidth: 1, overflow: 'hidden', paddingVertical: 18, gap: 2 },
  icon:  { fontSize: 22, marginBottom: 4 },
  days:  { fontSize: 30, fontWeight: '900', lineHeight: 34 },
  unit:  { fontSize: 10, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
  label: { fontSize: 11, color: 'rgba(255,255,255,0.60)', fontWeight: '700', letterSpacing: 0.3, marginTop: 2 },
});

// ─── Pillar Card ──────────────────────────────────────────────────────────────

function PillarCard({ label, icon, value, unit, note, color, progress }: {
  label: string; icon: React.ComponentProps<typeof Ionicons>['name'];
  value: string; unit: string; note: string; color: string; progress: number;
}) {
  return (
    <View style={[plS.card, { borderColor: color + '28' }]}>
      <LinearGradient colors={[color + '14', 'rgba(0,0,0,0.00)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={[plS.iconBox, { backgroundColor: color + '20' }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <Text style={plS.label}>{label}</Text>
      <Text style={[plS.value, { color: value === '—' ? 'rgba(255,255,255,0.35)' : color }]}>{value}</Text>
      <Text style={plS.unit}>{unit}</Text>
      <View style={plS.barTrack}>
        <View style={[plS.barFill, { width: `${Math.min(progress, 1) * 100}%` as any, backgroundColor: color }]} />
      </View>
      <Text style={plS.note}>{note}</Text>
    </View>
  );
}

const plS = StyleSheet.create({
  card:    { flex: 1, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 18, borderWidth: 1, overflow: 'hidden', paddingVertical: 16, paddingHorizontal: 10, gap: 4 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  label:   { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 1 },
  value:   { fontSize: 22, fontWeight: '900', lineHeight: 26 },
  unit:    { fontSize: 10, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
  barTrack:{ width: '80%', height: 3, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden', marginTop: 6 },
  barFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 2 },
  note:    { fontSize: 10, color: 'rgba(255,255,255,0.50)', textAlign: 'center', marginTop: 2 },
});

// ─── XP Progress Bar ─────────────────────────────────────────────────────────

function XPBar({ progress }: { progress: number }) {
  return (
    <View style={xpS.track}>
      <LinearGradient colors={['#ffd700', '#ffaa00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        style={[xpS.fill, { width: `${progress * 100}%` as any }]} />
    </View>
  );
}

const xpS = StyleSheet.create({
  track: { height: 6, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' },
  fill:  { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3 },
});

// ─── Confetti Particle ────────────────────────────────────────────────────────

function ConfettiParticle({ color, angle, distance, size, delay }: {
  color: string; angle: number; distance: number; size: number; delay: number;
}) {
  const op   = useRef(new Animated.Value(0)).current;
  const dist = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(delay),
      Animated.parallel([
        Animated.timing(op,   { toValue: 1, duration: 120, useNativeDriver: true }),
        Animated.timing(dist, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.timing(op, { toValue: 0, duration: 350, useNativeDriver: true }),
    ]).start();
  }, []);

  const tx = Math.cos(angle) * distance;
  const ty = Math.sin(angle) * distance;

  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: size, height: size, borderRadius: size / 2,
        backgroundColor: color,
        opacity: op,
        transform: [
          { translateX: dist.interpolate({ inputRange: [0, 1], outputRange: [0, tx] }) },
          { translateY: dist.interpolate({ inputRange: [0, 1], outputRange: [0, ty] }) },
        ],
      }}
    />
  );
}

// ─── Celebration Overlay ──────────────────────────────────────────────────────

const CONFETTI_COLORS = [
  '#ffd700', '#ff8c00', '#cd7f32', '#94a3b8',
  '#c084fc', '#4a90e2', '#3ecf8e', '#f97316',
  '#ffffff', '#ff6b6b',
];

function CelebrationOverlay({ badge, visible, onDone }: {
  badge: BadgeState | null; visible: boolean; onDone: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const flashOp  = useRef(new Animated.Value(0)).current;
  const badgeScale = useRef(new Animated.Value(0)).current;
  const badgeOp    = useRef(new Animated.Value(0)).current;
  const toastOp    = useRef(new Animated.Value(0)).current;
  const toastY     = useRef(new Animated.Value(-24)).current;
  const [confettiKey, setConfettiKey] = useState(0);

  useEffect(() => {
    if (visible && badge) {
      setMounted(true);
      setConfettiKey(k => k + 1);
      // Screen flash
      Animated.sequence([
        Animated.timing(flashOp, { toValue: 0.35, duration: 100, useNativeDriver: true }),
        Animated.timing(flashOp, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]).start();
      // Badge flies in
      Animated.parallel([
        Animated.spring(badgeScale, { toValue: 1, damping: 12, stiffness: 160, useNativeDriver: true }),
        Animated.timing(badgeOp,   { toValue: 1, duration: 300, useNativeDriver: true }),
      ]).start();
      // Toast slides in from top
      Animated.sequence([
        Animated.delay(400),
        Animated.parallel([
          Animated.spring(toastY, { toValue: 0, damping: 18, stiffness: 200, useNativeDriver: true }),
          Animated.timing(toastOp, { toValue: 1, duration: 280, useNativeDriver: true }),
        ]),
      ]).start();
      // Auto-dismiss after 2.8 s
      const t = setTimeout(() => {
        Animated.parallel([
          Animated.timing(badgeOp,  { toValue: 0, duration: 320, useNativeDriver: true }),
          Animated.timing(toastOp,  { toValue: 0, duration: 280, useNativeDriver: true }),
          Animated.timing(toastY,   { toValue: -24, duration: 280, useNativeDriver: true }),
        ]).start(() => { setMounted(false); onDone(); });
      }, 2800);
      return () => clearTimeout(t);
    } else {
      badgeScale.setValue(0); badgeOp.setValue(0);
      toastOp.setValue(0);    toastY.setValue(-24);
    }
  }, [visible, badge]);

  if (!mounted || !badge) return null;

  const tier  = badge.tier;
  const color = TIER_COLOR[tier];
  const glow  = TIER_GLOW[tier];
  const catColor = CATEGORY_COLOR[badge.category];

  const confettiParticles = Array.from({ length: badge.isSpecial ? 36 : 24 }, (_, i) => ({
    color:    CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    angle:    (i / (badge.isSpecial ? 36 : 24)) * Math.PI * 2,
    distance: 80 + (i % 3) * 40,
    size:     4 + (i % 3) * 2,
    delay:    (i % 6) * 40,
  }));

  return (
    <Modal transparent animationType="none" visible statusBarTranslucent>
      <Pressable style={celS.backdrop} onPress={onDone}>
        {/* Color flash */}
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: flashOp }]}
          pointerEvents="none"
        />

        {/* Toast */}
        <Animated.View style={[celS.toast, { opacity: toastOp, transform: [{ translateY: toastY }] }]}>
          <View style={[celS.toastDot, { backgroundColor: color }]} />
          <Text style={celS.toastLabel}>Achievement Unlocked</Text>
          <Text style={celS.toastName}>{badge.name}</Text>
          <View style={[celS.toastTierPill, { backgroundColor: color + '25', borderColor: color + '60' }]}>
            <Text style={[celS.toastTierText, { color }]}>{badge.tier}</Text>
          </View>
        </Animated.View>

        {/* Badge + confetti center */}
        <View style={celS.center} pointerEvents="none">
          <View style={celS.confettiOrigin}>
            {confettiParticles.map((p, i) => (
              <ConfettiParticle key={`${confettiKey}-${i}`} {...p} />
            ))}
          </View>

          <Animated.View
            style={[
              celS.badgeCircle,
              {
                opacity: badgeOp,
                transform: [{ scale: badgeScale }],
                borderColor: color + '80',
                shadowColor: glow,
              },
            ]}
          >
            <LinearGradient
              colors={[color + '30', 'rgba(0,0,0,0.00)']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons
              name={CATEGORY_ICON[badge.category] as any}
              size={52}
              color={catColor}
            />
            {badge.isSpecial && (
              <Text style={celS.specialEmoji}>✨</Text>
            )}
          </Animated.View>

          <Animated.Text style={[celS.badgeName, { opacity: badgeOp, color: '#ffffff' }]}>
            {badge.name}
          </Animated.Text>
          <Animated.Text style={[celS.badgeDesc, { opacity: badgeOp }]}>
            {badge.description.split('.')[0]}.
          </Animated.Text>
        </View>
      </Pressable>
    </Modal>
  );
}

const celS = StyleSheet.create({
  backdrop:       { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center' },
  toast: {
    position: 'absolute', top: 60, left: 20, right: 20,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: 'rgba(4,8,20,0.97)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 16, paddingVertical: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.6, shadowRadius: 18,
  },
  toastDot:      { width: 10, height: 10, borderRadius: 5 },
  toastLabel:    { fontSize: 11, color: 'rgba(255,255,255,0.60)', fontWeight: '700', letterSpacing: 0.8 },
  toastName:     { flex: 1, fontSize: 15, fontWeight: '800', color: '#ffffff' },
  toastTierPill: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  toastTierText: { fontSize: 11, fontWeight: '800' },

  center:        { alignItems: 'center', gap: 16 },
  confettiOrigin:{ position: 'absolute', width: 0, height: 0, alignItems: 'center', justifyContent: 'center' },

  badgeCircle: {
    width: 130, height: 130, borderRadius: 65,
    backgroundColor: 'rgba(10,15,30,0.85)',
    borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1, shadowRadius: 30,
  },
  specialEmoji: { position: 'absolute', bottom: 12, right: 12, fontSize: 18 },
  badgeName:     { fontSize: 22, fontWeight: '900', textAlign: 'center', marginTop: 8 },
  badgeDesc:     { fontSize: 13, color: 'rgba(255,255,255,0.60)', textAlign: 'center', paddingHorizontal: 32, lineHeight: 18 },
});

// ─── Badge Detail Sheet ───────────────────────────────────────────────────────

function BadgeDetailSheet({ badge, onClose }: { badge: BadgeState | null; onClose: () => void }) {
  const [mounted, setMounted] = useState(false);
  const ty = useSharedValue(600);
  const op = useSharedValue(0);

  const visible = badge !== null;

  useEffect(() => {
    if (visible) { setMounted(true); }
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      ty.value = withSpring(0, { damping: 22, stiffness: 200 });
      op.value = withTiming(1, { duration: 220 });
    } else {
      ty.value = withTiming(600, { duration: 280, easing: REasing.in(REasing.cubic) });
      op.value = withTiming(0,   { duration: 260 });
      const t = setTimeout(() => setMounted(false), 300);
      return () => clearTimeout(t);
    }
  }, [visible, mounted]);

  const sheetStyle    = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: op.value }));

  if (!mounted || !badge) return null;

  const color    = TIER_COLOR[badge.tier];
  const glow     = TIER_GLOW[badge.tier];
  const catColor = CATEGORY_COLOR[badge.category];
  const progressPct = badge.progress * 100;
  const progressText = formatProgress(badge);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchableWithoutFeedback onPress={onClose}>
          <Reanimated.View style={[bdS.backdrop, backdropStyle]} />
        </TouchableWithoutFeedback>
        <Reanimated.View style={[bdS.sheet, sheetStyle]}>
          <View style={bdS.handle} />

          {/* Large badge circle */}
          <View style={bdS.heroWrap}>
            <View style={[
              bdS.heroCircle,
              badge.unlocked
                ? { borderColor: color + '60', shadowColor: glow, shadowOpacity: 0.7, shadowRadius: 28 }
                : { borderColor: 'rgba(255,255,255,0.12)', shadowOpacity: 0 },
            ]}>
              {badge.unlocked ? (
                <LinearGradient
                  colors={[color + '28', 'rgba(0,0,0,0.00)']}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
              ) : (
                <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.65)' }]} />
              )}
              <Ionicons
                name={CATEGORY_ICON[badge.category] as any}
                size={46}
                color={badge.unlocked ? catColor : 'rgba(255,255,255,0.15)'}
              />
              {!badge.unlocked && (
                <View style={bdS.lockOverlay}>
                  <Ionicons name="lock-closed" size={16} color="rgba(255,255,255,0.30)" />
                </View>
              )}
              {badge.isSpecial && badge.unlocked && (
                <Text style={bdS.specialMark}>✨</Text>
              )}
            </View>

            {/* Tier + category pills */}
            <View style={bdS.pillRow}>
              <View style={[bdS.tierPill, { backgroundColor: color + '20', borderColor: color + '55' }]}>
                <View style={[bdS.tierDot, { backgroundColor: color }]} />
                <Text style={[bdS.tierText, { color }]}>{badge.tier}</Text>
              </View>
              <View style={[bdS.catPill, { backgroundColor: catColor + '15', borderColor: catColor + '40' }]}>
                <Ionicons name={CATEGORY_ICON[badge.category] as any} size={11} color={catColor} />
                <Text style={[bdS.catText, { color: catColor }]}>{badge.category}</Text>
              </View>
            </View>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={bdS.body}>
            {/* Name */}
            <Text style={bdS.name}>{badge.name}</Text>

            {/* Description */}
            <Text style={bdS.description}>{badge.description}</Text>

            {/* Unlock requirement */}
            <View style={bdS.requirementBox}>
              <Ionicons name="flag-outline" size={14} color="rgba(255,255,255,0.35)" />
              <Text style={bdS.requirementLabel}>Requirement</Text>
              <Text style={bdS.requirementText}>{badge.requirement}</Text>
            </View>

            {/* Progress */}
            {!badge.unlocked && (
              <View style={bdS.progressSection}>
                <View style={bdS.progressLabelRow}>
                  <Text style={bdS.progressLabel}>Progress</Text>
                  <Text style={bdS.progressPct}>{Math.round(progressPct)}%</Text>
                </View>
                <View style={bdS.progressTrack}>
                  <LinearGradient
                    colors={[color, glow]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                    style={[bdS.progressFill, { width: `${progressPct}%` as any }]}
                  />
                </View>
                <Text style={bdS.progressDetail}>{progressText}</Text>
              </View>
            )}

            {/* Unlocked date */}
            {badge.unlocked && (
              <View style={bdS.unlockedRow}>
                <Ionicons name="checkmark-circle" size={16} color="#3ecf8e" />
                <Text style={bdS.unlockedText}>
                  {badge.unlockedAt
                    ? `Unlocked on ${new Date(badge.unlockedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`
                    : 'Unlocked'}
                </Text>
              </View>
            )}
          </ScrollView>

          {/* Close */}
          <Pressable style={bdS.closeBtn} onPress={onClose}>
            <Text style={bdS.closeBtnText}>Close</Text>
          </Pressable>
        </Reanimated.View>
      </View>
    </Modal>
  );
}

const bdS = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(4,8,20,0.98)',
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 24, paddingBottom: 40,
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.8, shadowRadius: 28,
    maxHeight: '85%',
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.15)', alignSelf: 'center', marginTop: 12, marginBottom: 8 },

  heroWrap:   { alignItems: 'center', paddingTop: 12, gap: 14 },
  heroCircle: {
    width: 110, height: 110, borderRadius: 55,
    backgroundColor: 'rgba(10,15,30,0.90)',
    borderWidth: 2, alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 0 },
  },
  lockOverlay: { position: 'absolute', bottom: 10, right: 10, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center' },
  specialMark: { position: 'absolute', bottom: 8, right: 8, fontSize: 16 },
  pillRow:     { flexDirection: 'row', gap: 8 },
  tierPill:    { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 20, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 5 },
  tierDot:     { width: 7, height: 7, borderRadius: 3.5 },
  tierText:    { fontSize: 12, fontWeight: '800' },
  catPill:     { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 20, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 5 },
  catText:     { fontSize: 12, fontWeight: '700' },

  body:           { paddingTop: 20, paddingBottom: 12 },
  name:           { fontSize: 22, fontWeight: '900', color: '#ffffff', marginBottom: 10, textAlign: 'center' },
  description:    { fontSize: 14, color: 'rgba(255,255,255,0.50)', lineHeight: 22, textAlign: 'center', marginBottom: 20 },

  requirementBox: {
    flexDirection: 'column', gap: 4,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 16, paddingVertical: 12, marginBottom: 20,
  },
  requirementLabel: { fontSize: 10, color: 'rgba(255,255,255,0.50)', fontWeight: '700', letterSpacing: 1.2 },
  requirementText:  { fontSize: 15, color: '#ffffff', fontWeight: '700' },

  progressSection:  { gap: 8, marginBottom: 16 },
  progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  progressLabel:    { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 0.8 },
  progressPct:      { fontSize: 14, fontWeight: '900', color: '#ffffff' },
  progressTrack:    { height: 8, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 4, overflow: 'hidden' },
  progressFill:     { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4 },
  progressDetail:   { fontSize: 12, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },

  unlockedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center', marginBottom: 16 },
  unlockedText:{ fontSize: 13, color: '#3ecf8e', fontWeight: '700' },

  closeBtn:     { marginTop: 4, borderRadius: 16, paddingVertical: 15, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  closeBtnText: { fontSize: 16, fontWeight: '700', color: 'rgba(255,255,255,0.60)' },
});

// ─── Badge Grid Cell ──────────────────────────────────────────────────────────

function BadgeCell({ badge, onPress, earned = 0, tiers = 1 }: {
  badge: BadgeState; onPress: () => void; earned?: number; tiers?: number;
}) {
  const color    = TIER_COLOR[badge.tier];
  const glow     = TIER_GLOW[badge.tier];
  const catColor = CATEGORY_COLOR[badge.category];

  return (
    <Pressable
      style={({ pressed }) => [bgS.cell, { width: CELL_W }, pressed && { opacity: 0.80 }]}
      onPress={onPress}
    >
      {/* Unlocked glow bg */}
      {badge.unlocked && (
        <LinearGradient
          colors={[color + '18', 'rgba(0,0,0,0.00)']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: 18 }]}
          pointerEvents="none"
        />
      )}

      {/* Circle medal */}
      <View style={[
        bgS.circle,
        badge.unlocked
          ? { borderColor: color + '55', shadowColor: glow, shadowOpacity: 0.55, shadowRadius: 12 }
          : { borderColor: 'rgba(255,255,255,0.10)' },
      ]}>
        {badge.unlocked ? (
          <LinearGradient
            colors={[color + '25', 'rgba(0,0,0,0.00)']}
            start={{ x: 0.3, y: 0 }} end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
        )}

        <Ionicons
          name={CATEGORY_ICON[badge.category] as any}
          size={26}
          color={badge.unlocked ? catColor : 'rgba(255,255,255,0.12)'}
        />
        {!badge.unlocked && (
          <View style={bgS.lockBadge}>
            <Ionicons name="lock-closed" size={9} color="rgba(255,255,255,0.35)" />
          </View>
        )}
        {badge.isSpecial && badge.unlocked && (
          <Text style={bgS.specialStar}>✨</Text>
        )}
      </View>

      {/* Name */}
      <Text
        style={[bgS.name, !badge.unlocked && bgS.nameLocked]}
        numberOfLines={2}
      >
        {badge.name}
      </Text>

      {/* Tier pill */}
      <View style={[bgS.tierChip, { backgroundColor: color + (badge.unlocked ? '22' : '0D'), borderColor: color + (badge.unlocked ? '55' : '25') }]}>
        <Text style={[bgS.tierText, { color: badge.unlocked ? color : color + '60' }]}>{badge.tier}</Text>
      </View>

      {/* Requirement (locked) or unlock date (unlocked) */}
      {badge.unlocked ? (
        badge.unlockedAt ? (
          <Text style={bgS.unlockedDate} numberOfLines={1}>
            {new Date(badge.unlockedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </Text>
        ) : null
      ) : (
        <>
          <Text style={bgS.reqText} numberOfLines={2}>{badge.requirement}</Text>
          <View style={bgS.progTrack}>
            {/* Nothing logged yet = empty bar (time badges would otherwise read 0 as "fastest") */}
            <View style={[bgS.progFill, { width: `${badge.current > 0 ? Math.round(badge.progress * 100) : 0}%`, backgroundColor: color }]} />
          </View>
        </>
      )}
      {tiers > 1 && (
        <View style={bgS.tierDots} accessibilityLabel={`${earned} of ${tiers} tiers earned`}>
          {Array.from({ length: tiers }, (_, i) => (
            <View key={i} style={[bgS.tierDot, i < earned && { backgroundColor: color }]} />
          ))}
        </View>
      )}

      {/* Mini progress bar for locked badges */}
      {!badge.unlocked && badge.progress > 0 && (
        <View style={bgS.miniTrack}>
          <View style={[bgS.miniFill, { width: `${badge.progress * 100}%` as any, backgroundColor: color }]} />
        </View>
      )}
    </Pressable>
  );
}

const bgS = StyleSheet.create({
  cell: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)',
    alignItems: 'center', overflow: 'hidden',
    paddingVertical: 14, paddingHorizontal: 8, gap: 6,
  },
  circle: {
    width: 60, height: 60, borderRadius: 30,
    borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 0 },
    backgroundColor: 'rgba(10,15,30,0.80)',
  },
  lockBadge: {
    position: 'absolute', bottom: 2, right: 2,
    width: 16, height: 16, borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.80)',
    alignItems: 'center', justifyContent: 'center',
  },
  specialStar:  { position: 'absolute', bottom: 2, right: 2, fontSize: 10 },
  name:         { fontSize: 11, fontWeight: '800', color: '#ffffff', textAlign: 'center', lineHeight: 14 },
  nameLocked:   { color: 'rgba(255,255,255,0.50)' },
  tierChip:     { borderRadius: 20, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  tierText:     { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  reqText:      { fontSize: 10, color: 'rgba(255,255,255,0.55)', textAlign: 'center', lineHeight: 13, paddingHorizontal: 2 },
  progTrack:    { alignSelf: 'stretch', height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.10)', marginTop: 6, marginHorizontal: 6, overflow: 'hidden' },
  progFill:     { height: 3, borderRadius: 2 },
  tierDots:     { flexDirection: 'row', gap: 4, marginTop: 6 },
  tierDot:      { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.15)' },
  unlockedDate: { fontSize: 10, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
  miniTrack:    { width: '80%', height: 2, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 1, overflow: 'hidden' },
  miniFill:     { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 1 },
});

// ─── Recent Badge Pill ────────────────────────────────────────────────────────

function RecentBadgePill({ badge, onPress }: { badge: BadgeState; onPress: () => void }) {
  const color    = TIER_COLOR[badge.tier];
  const glow     = TIER_GLOW[badge.tier];
  const catColor = CATEGORY_COLOR[badge.category];
  return (
    <Pressable
      style={({ pressed }) => [rcS.pill, pressed && { opacity: 0.80 }]}
      onPress={onPress}
    >
      <LinearGradient
        colors={[color + '18', 'rgba(0,0,0,0.00)']}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: 18 }]}
        pointerEvents="none"
      />
      <View style={[rcS.circle, { borderColor: color + '55', shadowColor: glow }]}>
        <LinearGradient
          colors={[color + '28', 'rgba(0,0,0,0.00)']}
          start={{ x: 0.3, y: 0 }} end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <Ionicons name={CATEGORY_ICON[badge.category] as any} size={20} color={catColor} />
      </View>
      <Text style={rcS.name} numberOfLines={1}>{badge.name}</Text>
      <Text style={[rcS.tier, { color }]}>{badge.tier}</Text>
      {badge.unlockedAt && (
        <Text style={rcS.date}>
          {new Date(badge.unlockedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
        </Text>
      )}
    </Pressable>
  );
}

const rcS = StyleSheet.create({
  pill: {
    width: 100, alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    paddingVertical: 14, paddingHorizontal: 8, overflow: 'hidden', gap: 5,
  },
  circle: {
    width: 48, height: 48, borderRadius: 24,
    borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', backgroundColor: 'rgba(10,15,30,0.80)',
    shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.55, shadowRadius: 10,
  },
  name: { fontSize: 10, fontWeight: '800', color: '#ffffff', textAlign: 'center', lineHeight: 13 },
  tier: { fontSize: 10, fontWeight: '800' },
  date: { fontSize: 10, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
});

// ─── Progress Screen ──────────────────────────────────────────────────────────

export default function ProgressScreen() {
  const [range, setRange] = useState<Range>('Month');
  const [selectedCategory, setSelectedCategory] = useState<'All' | BadgeCategory>('All');
  const [selectedBadge, setSelectedBadge]       = useState<BadgeState | null>(null);
  const [celebrationBadge, setCelebrationBadge] = useState<BadgeState | null>(null);
  const [celebVisible, setCelebVisible]         = useState(false);

  const { userId } = useAuth();
  const { data } = useProgress();

  // Reload history every time the tab comes into view
  useFocusEffect(useCallback(() => { void refreshProgress(userId); }, [userId]));

  const totalXP = data?.totalXP ?? 0;
  const { level, progress, xpIn, xpNeeded } = levelFromXP(totalXP);
  const { title: rankTitle, icon: rankIcon } = rankForLevel(level);

  const weightData = useMemo(() => (data ? weightSeries(data, range) : []), [data, range]);
  const pillarData = useMemo(
    () => (data ? pillarAverages(data, range) : { recovery: null, calories: null, workouts: 0 }),
    [data, range],
  );
  const kcalTarget    = data?.targets.kcal ?? 2500;
  const weightGoal    = data?.profile?.goal_weight ? Number(data.profile.goal_weight) : null;
  const currentWeight = weightData.length
    ? weightData[weightData.length - 1].value
    : (data?.profile?.current_weight ? Number(data.profile.current_weight) : null);

  const badges = useMemo(
    () => computeBadges(data?.stats ?? EMPTY_STATS, data?.unlockDates ?? {}),
    [data],
  );

  const { unlocked: unlockedCount, total } = useMemo(() => badgeCount(data?.stats ?? EMPTY_STATS), [data]);

  const recent  = useMemo(() => recentBadges(badges), [badges]);
  const filtered = useMemo(() =>
    selectedCategory === 'All' ? badges : badges.filter(b => b.category === selectedCategory),
    [badges, selectedCategory],
  );

  // One tile per badge family (Bronze → Legendary): the next tier to earn,
  // or the top tier once all are earned
  const families = useMemo(() => {
    const byName = new Map<string, BadgeState[]>();
    for (const b of filtered) byName.set(b.name, [...(byName.get(b.name) ?? []), b]);
    return [...byName.values()].map(list => {
      const sorted = [...list].sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
      return {
        badge:  sorted.find(b => !b.unlocked) ?? sorted[sorted.length - 1],
        earned: sorted.filter(b => b.unlocked).length,
        tiers:  sorted.length,
      };
    });
  }, [filtered]);

  // Build rows of 3 for the grid
  const gridRows = useMemo(() => {
    const rows: typeof families[] = [];
    for (let i = 0; i < families.length; i += 3) rows.push(families.slice(i, i + 3));
    return rows;
  }, [families]);

  const handleBadgePress = useCallback((badge: BadgeState) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedBadge(badge);
  }, []);

  const triggerCelebration = useCallback((badge: BadgeState) => {
    setCelebrationBadge(badge);
    setCelebVisible(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);

  return (
    <View style={s.root}>
      <AppBackground />
      <SafeAreaView style={s.safe}>

        {/* ── Header ─────────────────────────────────────────────────────── */}
        <View style={s.header}>
          <View>
            <Text style={s.title}>Progress</Text>
            <Text style={s.subtitle}>Track your journey</Text>
          </View>
          {/* Badge count pill in header */}
          <View style={s.headerBadge}>
            <Ionicons name="medal-outline" size={14} color="#ffd700" />
            <Text style={s.headerBadgeText}>{unlockedCount}/{total}</Text>
          </View>
        </View>

        <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

          {/* ── Redy Wrapped ────────────────────────────────────────────── */}
          <WrappedEntryCard />

          {/* ── XP & Level Card ─────────────────────────────────────────── */}
          <View style={s.glassCard}>
            <LinearGradient colors={['rgba(255,215,0,0.08)', 'rgba(0,0,0,0.00)']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill} pointerEvents="none" />
            <View style={s.xpRow}>
              <View style={s.levelBadge}>
                <LinearGradient colors={['#ffd700', '#ff8c00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill} />
                <Text style={s.levelNum}>{level}</Text>
              </View>
              <View style={s.xpInfo}>
                <View style={s.rankRow}>
                  <Text style={s.rankIcon}>{rankIcon}</Text>
                  <Text style={s.rankTitle}>{rankTitle}</Text>
                  <View style={s.rankDot} />
                  <Text style={s.xpTotal}>{totalXP.toLocaleString()} XP total</Text>
                </View>
                <XPBar progress={progress} />
                <Text style={s.xpSub}>{xpIn.toLocaleString()} / {xpNeeded.toLocaleString()} XP to Level {level + 1}</Text>
              </View>
            </View>
          </View>

          {/* ── Streaks ──────────────────────────────────────────────────── */}
          <View style={s.sectionHeader}>
            <Text style={s.sectionLabel}>CURRENT STREAKS</Text>
          </View>
          <View style={s.threeCol}>
            <StreakCard label="Training"  days={data?.streaks.training  ?? 0} icon="🏋️" color="#ff3b30" />
            <StreakCard label="Nutrition" days={data?.streaks.nutrition ?? 0} icon="🥗" color="#ff9500" />
            <StreakCard label="Recovery"  days={data?.streaks.recovery  ?? 0} icon="😴" color="#4a90e2" />
          </View>

          {/* ── Weight Chart ─────────────────────────────────────────────── */}
          <View style={s.sectionHeader}>
            <Text style={s.sectionLabel}>TRENDS</Text>
            <View style={{ flex: 1 }} />
            <View style={s.rangeMiniRow}>
              {RANGES.map(r => {
                const active = r === range;
                return (
                  <Pressable
                    key={r}
                    hitSlop={{ top: 8, bottom: 8 }}
                    style={[s.rangeMini, active && s.rangeMiniActive]}
                    onPress={() => { Haptics.selectionAsync(); setRange(r); }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[s.rangeMiniText, active && s.rangeMiniTextActive]}>{r}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <Text style={s.cardKicker}>BODY WEIGHT</Text>
          <View style={[s.glassCard, { borderColor: 'rgba(74,144,226,0.25)' }]}>
            <LinearGradient colors={['rgba(74,144,226,0.08)', 'rgba(0,0,0,0.00)']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill} pointerEvents="none" />
            <View style={s.weightStatRow}>
              <View style={s.weightStat}>
                <Text style={[s.weightStatNum, currentWeight === null && s.muted]}>{currentWeight ?? '—'}</Text>
                <Text style={s.weightStatLabel}>lbs now</Text>
              </View>
              <View style={s.weightArrow}>
                <Ionicons name="arrow-forward" size={16} color="rgba(255,255,255,0.20)" />
              </View>
              <View style={[s.weightStat, { alignItems: 'flex-end' }]}>
                <Text style={[s.weightStatNum, { color: weightGoal === null ? 'rgba(255,255,255,0.35)' : '#3ecf8e' }]}>{weightGoal ?? '—'}</Text>
                <Text style={s.weightStatLabel}>lbs goal</Text>
              </View>
              <View style={s.weightRemain}>
                <Text style={s.weightRemainNum}>
                  {currentWeight && weightGoal
                    ? `${currentWeight > weightGoal ? '-' : '+'}${Math.abs(currentWeight - weightGoal).toFixed(1)}`
                    : '—'}
                </Text>
                <Text style={s.weightRemainLabel}>lbs to go</Text>
              </View>
            </View>
            {weightData.length > 0 ? (
              <WeightChart data={weightData} goal={weightGoal} />
            ) : (
              <Text style={s.emptyHint}>
                No weigh-ins in this range yet. Tap + to log your weight and your trend will show here.
              </Text>
            )}
          </View>

          {/* ── Pillar Breakdown ──────────────────────────────────────────── */}
          <View style={s.sectionHeader}>
            <Text style={s.sectionLabel}>PILLAR AVERAGES</Text>
            <Text style={s.sectionMeta}>{range}</Text>
          </View>
          <View style={s.threeCol}>
            <PillarCard label="RECOVERY" icon="moon-outline"
              value={pillarData.recovery?.toString() ?? '—'} unit="/ 10 avg"
              note={pillarData.recovery === null ? 'No check-ins yet' : pillarData.recovery >= 7 ? 'Above target' : 'Below target'}
              color="#4a90e2" progress={(pillarData.recovery ?? 0) / 10} />
            <PillarCard label="NUTRITION" icon="nutrition-outline"
              value={pillarData.calories?.toLocaleString() ?? '—'} unit="cal avg"
              note={pillarData.calories === null ? 'No meals logged yet' : `${Math.round((pillarData.calories / kcalTarget) * 100)}% of target`}
              color="#ff9500" progress={Math.min((pillarData.calories ?? 0) / kcalTarget, 1)} />
            <PillarCard label="TRAINING" icon="barbell-outline"
              value={pillarData.workouts.toString()} unit="sessions/wk"
              note={pillarData.workouts >= 4 ? 'On track' : 'Increase volume'}
              color="#ff3b30" progress={Math.min(pillarData.workouts / 5, 1)} />
          </View>

          {/* ══ ACHIEVEMENTS ════════════════════════════════════════════════ */}
          <View style={[s.sectionHeader, { marginTop: 6 }]}>
            <Text style={s.sectionLabel}>ACHIEVEMENTS</Text>
            <View style={s.achieveBadgeCount}>
              <Ionicons name="medal" size={12} color="#ffd700" />
              <Text style={s.achieveBadgeText}>{unlockedCount} / {total}</Text>
            </View>
          </View>

          {/* ── Recent Achievements row ─────────────────────────────────── */}
          {recent.length > 0 && (
            <>
              <Text style={s.subSectionLabel}>Recently Earned</Text>
              <View style={s.recentRow}>
                {recent.map(b => (
                  <RecentBadgePill
                    key={b.id}
                    badge={b}
                    onPress={() => handleBadgePress(b)}
                  />
                ))}
              </View>
            </>
          )}

          {/* ── Category filter pills ────────────────────────────────────── */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.catFilterScroll}
            contentContainerStyle={s.catFilterRow}
          >
            {CATEGORIES.map(cat => {
              const active = cat === selectedCategory;
              const color  = cat === 'All' ? '#ffffff' : CATEGORY_COLOR[cat as BadgeCategory];
              return (
                <Pressable
                  key={cat}
                  style={[
                    s.catPill,
                    active
                      ? { backgroundColor: color + '22', borderColor: color + '55' }
                      : { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.12)' },
                  ]}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSelectedCategory(cat); }}
                >
                  {cat !== 'All' && (
                    <Ionicons
                      name={CATEGORY_ICON[cat as BadgeCategory] as any}
                      size={12}
                      color={active ? color : 'rgba(255,255,255,0.40)'}
                    />
                  )}
                  <Text style={[s.catPillText, { color: active ? color : 'rgba(255,255,255,0.40)' }]}>{cat}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* ── Badge grid (3 columns) ──────────────────────────────────── */}
          <View style={s.grid}>
            {gridRows.map((row, rowIdx) => (
              <View key={rowIdx} style={s.gridRow}>
                {row.map(f => (
                  <BadgeCell
                    key={f.badge.id}
                    badge={f.badge}
                    earned={f.earned}
                    tiers={f.tiers}
                    onPress={() => handleBadgePress(f.badge)}
                  />
                ))}
                {/* Fill empty slots in last row so alignment stays consistent */}
                {Array.from({ length: 3 - row.length }).map((_, i) => (
                  <View key={`ph-${i}`} style={{ width: CELL_W }} />
                ))}
              </View>
            ))}
          </View>

          {/* Demo trigger — tap any unlocked badge to see celebration */}
          {__DEV__ && (
            <View style={s.devRow}>
              <Pressable
                style={s.devBtn}
                onPress={() => {
                  const demo = badges.find(b => b.unlocked);
                  if (demo) triggerCelebration(demo);
                }}
              >
                <Ionicons name="construct-outline" size={12} color="rgba(255,165,0,0.55)" />
                <Text style={s.devBtnText}>Preview unlock animation</Text>
              </Pressable>
            </View>
          )}

        </ScrollView>
      </SafeAreaView>

      {/* ── Badge detail sheet ─────────────────────────────────────────────── */}
      <BadgeDetailSheet badge={selectedBadge} onClose={() => setSelectedBadge(null)} />

      {/* ── Unlock celebration ─────────────────────────────────────────────── */}
      <CelebrationOverlay
        badge={celebrationBadge}
        visible={celebVisible}
        onDone={() => { setCelebVisible(false); setCelebrationBadge(null); }}
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root:  { flex: 1 },
  safe:  { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: GRID_PAD, paddingBottom: 130 },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6 },
  title:    { fontSize: 28, fontWeight: '800', color: '#ffffff', letterSpacing: 0.5 },
  subtitle: { fontSize: 13, color: 'rgba(255,255,255,0.50)', marginTop: 2 },
  headerBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,215,0,0.12)', borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,215,0,0.30)', paddingHorizontal: 12, paddingVertical: 6 },
  headerBadgeText: { fontSize: 12, fontWeight: '800', color: '#ffd700' },

  rangeMiniRow: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  rangeMini:    { height: 28, paddingHorizontal: 10, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rangeMiniActive: { backgroundColor: 'rgba(74,144,226,0.28)' },
  rangeMiniText:   { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.60)' },
  rangeMiniTextActive: { color: '#ffffff' },
  muted:        { color: 'rgba(255,255,255,0.50)' },
  cardKicker:   { fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.4, marginBottom: 8 },
  rangePill:       { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  rangePillActive: { backgroundColor: 'rgba(74,144,226,0.22)', borderColor: 'rgba(74,144,226,0.55)' },
  rangePillText:       { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.60)' },
  rangePillTextActive: { color: '#4a90e2' },

  glassCard: { backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', padding: 18, overflow: 'hidden', marginBottom: 20 },

  xpRow:     { flexDirection: 'row', alignItems: 'center', gap: 16 },
  levelBadge:{ width: 58, height: 58, borderRadius: 17, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexShrink: 0, shadowColor: '#ffd700', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.55, shadowRadius: 12 },
  levelNum:  { fontSize: 26, fontWeight: '900', color: '#ffffff' },
  xpInfo:    { flex: 1, gap: 6 },
  emptyHint: { fontSize: 13, color: 'rgba(255,255,255,0.60)', textAlign: 'center', paddingVertical: 28, paddingHorizontal: 12, lineHeight: 19 },
  rankRow:   { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rankIcon:  { fontSize: 15 },
  rankTitle: { fontSize: 16, fontWeight: '800', color: '#ffffff' },
  rankDot:   { width: 3, height: 3, borderRadius: 1.5, backgroundColor: 'rgba(255,255,255,0.25)' },
  xpTotal:   { fontSize: 12, color: 'rgba(255,255,255,0.60)', fontWeight: '600' },
  xpSub:     { fontSize: 11, color: 'rgba(255,255,255,0.50)', fontWeight: '600', marginTop: 2 },

  weightStatRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, gap: 8 },
  weightStat:    { gap: 2 },
  weightStatNum: { fontSize: 22, fontWeight: '900', color: '#ffffff' },
  weightStatLabel: { fontSize: 10, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
  weightArrow:   { flex: 1, alignItems: 'center' },
  weightRemain:  { marginLeft: 'auto' as any, backgroundColor: 'rgba(62,207,142,0.12)', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(62,207,142,0.28)', paddingHorizontal: 10, paddingVertical: 5, alignItems: 'center' },
  weightRemainNum:   { fontSize: 16, fontWeight: '900', color: '#3ecf8e' },
  weightRemainLabel: { fontSize: 10, color: 'rgba(62,207,142,0.65)', fontWeight: '700' },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sectionLabel:  { fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.4 },
  sectionMeta:   { fontSize: 11, fontWeight: '700', color: '#4a90e2', backgroundColor: 'rgba(74,144,226,0.13)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20 },

  threeCol: { flexDirection: 'row', gap: 10, marginBottom: 20 },

  // Achievements section
  achieveBadgeCount: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,215,0,0.12)', borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,215,0,0.28)', paddingHorizontal: 10, paddingVertical: 3 },
  achieveBadgeText:  { fontSize: 11, fontWeight: '800', color: '#ffd700' },

  subSectionLabel: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.2, marginBottom: 10 },
  recentRow:       { flexDirection: 'row', gap: 10, marginBottom: 20 },

  catFilterScroll:  { marginBottom: 14 },
  catFilterRow:     { flexDirection: 'row', gap: 8, paddingRight: 4 },
  catPill:          { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 20, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 },
  catPillText:      { fontSize: 12, fontWeight: '700' },

  grid:    { gap: GRID_GAP },
  gridRow: { flexDirection: 'row', gap: GRID_GAP },

  devRow: { alignItems: 'center', marginTop: 16 },
  devBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: 'rgba(255,165,0,0.25)', borderStyle: 'dashed', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  devBtnText: { fontSize: 11, color: 'rgba(255,165,0,0.55)', fontWeight: '600' },
});
