import { formatSet } from '@/lib/sets';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { AppBackground } from '@/components/AppBackground';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import {
  LogExerciseDetail,
  WorkoutLog,
  WorkoutTemplateWithExercises,
  deleteWorkoutLog,
  fetchLastWorkoutLogByName,
  fetchRecentWorkoutLogs,
  fetchWorkoutTemplates,
} from '@/lib/database';
import { useAuth } from '@/lib/authContext';
import { useWorkout } from '@/lib/workoutContext';
import {
  QUICK_START_TEMPLATES,
  type QuickStartTemplate,
} from '@/lib/quickStartTemplates';

// ─── Constants ─────────────────────────────────────────────────────────────────

const TODAY_STR = new Date().toLocaleDateString('en-US', {
  weekday: 'long', month: 'long', day: 'numeric',
});

const CARD_W = 162;
const { width: SW } = Dimensions.get('window');

// ─── Rookie Path Data ───────────────────────────────────────────────────────────

interface RookieWeek {
  week:    number;
  phase:   string;
  days:    number;
  split:   string;
  note:    string;
  xp:      number;
}

const ROOKIE_WEEKS: RookieWeek[] = [
  { week: 1,  phase: 'Foundation',   days: 3, split: 'Full Body A/B',        note: "Don't overthink it — show up, move the weight, go home.",        xp: 500 },
  { week: 2,  phase: 'Foundation',   days: 3, split: 'Full Body A/B',        note: 'Your body is still learning the movements. Focus on form.',        xp: 500 },
  { week: 3,  phase: 'Foundation',   days: 3, split: 'Full Body A/B',        note: "By now the bar path should feel natural. Add 5 lbs on compounds.", xp: 500 },
  { week: 4,  phase: 'Foundation',   days: 3, split: 'Full Body A/B',        note: "Last week of full body. You've built a base. Own it.",             xp: 500 },
  { week: 5,  phase: 'Development',  days: 4, split: 'Upper / Lower',        note: 'Welcome to the split. You earned this upgrade.',                  xp: 500 },
  { week: 6,  phase: 'Development',  days: 4, split: 'Upper / Lower',        note: 'Keep rest times honest — 90s compound, 60s isolation.',           xp: 500 },
  { week: 7,  phase: 'Development',  days: 4, split: 'Upper / Lower',        note: 'Add a set where you feel strong. Progressive overload is king.',   xp: 500 },
  { week: 8,  phase: 'Development',  days: 4, split: 'Upper / Lower',        note: 'Volume peak for this phase. You should feel the work.',            xp: 500 },
  { week: 9,  phase: 'Strength',     days: 5, split: 'Push / Pull / Legs',   note: 'PPL is the real deal. Welcome to the big leagues.',               xp: 500 },
  { week: 10, phase: 'Strength',     days: 5, split: 'Push / Pull / Legs',   note: 'Aim for 2-3 reps in reserve on every working set.',               xp: 500 },
  { week: 11, phase: 'Strength',     days: 5, split: 'Push / Pull / Legs',   note: 'Volume peaks here. Push hard — deload is next week.',             xp: 500 },
  { week: 12, phase: 'Deload',       days: 3, split: 'Full Body (light)',     note: "Drop weight 40%, keep the movement. Your body heals here.",       xp: 500 },
];

// ─── Helpers ───────────────────────────────────────────────────────────────────

function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function fmtVolume(vol: number): string {
  if (vol >= 1000) return `${(vol / 1000).toFixed(1)}k lbs`;
  return `${Math.round(vol)} lbs`;
}

function relativeDate(iso: string): string {
  const diffMs   = Date.now() - new Date(iso).getTime();
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7)  return `${diffDays} days ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fullDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
  });
}

function estDuration(numExercises: number): string {
  return `~${Math.max(20, numExercises * 8)} min`;
}

function funComparison(lbs: number): string {
  if (lbs >= 300000) return `${(lbs / 300000).toFixed(1)}× a blue whale`;
  if (lbs >= 12000)  return `${(lbs / 12000).toFixed(1)}× an elephant`;
  if (lbs >= 3000)   return `${(lbs / 3000).toFixed(1)}× a small car`;
  if (lbs >= 900)    return `${(lbs / 900).toFixed(1)}× a grand piano`;
  if (lbs >= 150)    return `${(lbs / 150).toFixed(1)}× a refrigerator`;
  return `${Math.round(lbs)} lbs total`;
}

// ─── Quick Start Card ──────────────────────────────────────────────────────────

function QuickStartCard({
  template, onPress, onEdit,
}: {
  template: QuickStartTemplate;
  onPress:  () => void;
  onEdit:   () => void;
}) {
  return (
    <View style={qsS.cardWrap}>
      <Pressable
        style={({ pressed }) => [qsS.card, pressed && { opacity: 0.82 }]}
        onPress={onPress}
      >
        <LinearGradient
          colors={[template.color + '22', template.color + '08']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill} pointerEvents="none"
        />
        <View style={[qsS.topBorder, { backgroundColor: template.color }]} />

        <View style={qsS.body}>
          <View style={[qsS.iconBox, { backgroundColor: template.color + '22' }]}>
            <Ionicons name={template.icon as any} size={18} color={template.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={qsS.name}>{template.name}</Text>
            <Text style={qsS.muscle}>{template.muscle}</Text>
          </View>
        </View>

        <View style={qsS.footer}>
          <View style={qsS.metaRow}>
            <Ionicons name="time-outline" size={11} color="rgba(255,255,255,0.35)" />
            <Text style={qsS.meta}>{template.duration}</Text>
            <Text style={qsS.dot}>·</Text>
            <Text style={qsS.meta}>{template.exercises.length} exercises</Text>
          </View>
          <View style={[qsS.playBtn, { backgroundColor: template.color }]}>
            <Ionicons name="play" size={12} color="#ffffff" />
          </View>
        </View>
      </Pressable>

      {/* Edit pencil — absolutely positioned so it doesn't trigger card press */}
      <Pressable
        style={({ pressed }) => [qsS.editBtn, pressed && { opacity: 0.5 }]}
        onPress={onEdit}
        hitSlop={10}
      >
        <Ionicons name="pencil-outline" size={13} color="rgba(255,255,255,0.45)" />
      </Pressable>
    </View>
  );
}

const qsS = StyleSheet.create({
  card: {
    width: 168,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 18, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    overflow: 'hidden',
  },
  topBorder: { height: 3, width: '100%' },
  body: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    padding: 14, paddingBottom: 10,
  },
  iconBox: {
    width: 34, height: 34, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  name:   { fontSize: 13, fontWeight: '800', color: '#ffffff', lineHeight: 17 },
  muscle: { fontSize: 10, color: 'rgba(255,255,255,0.40)', fontWeight: '600', marginTop: 2 },
  footer: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, paddingBottom: 13,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta:    { fontSize: 10, color: 'rgba(255,255,255,0.35)', fontWeight: '600' },
  dot:     { fontSize: 10, color: 'rgba(255,255,255,0.20)' },
  playBtn: {
    width: 26, height: 26, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
  },
  cardWrap: { position: 'relative' },
  editBtn: {
    position: 'absolute', top: 10, right: 10,
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center', justifyContent: 'center',
  },
});

// ─── Rookie Path Card (locked/unlocked) ────────────────────────────────────────

function RookiePathCard({ onPress }: { onPress: () => void }) {
  const isPremium = false; // hardcoded for now — wire to real entitlement later

  return (
    <Pressable
      style={({ pressed }) => [rookS.card, pressed && { opacity: 0.85 }]}
      onPress={onPress}
    >
      <LinearGradient
        colors={['rgba(192,132,252,0.18)', 'rgba(99,102,241,0.10)']}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill} pointerEvents="none"
      />

      {/* Left accent bar */}
      <LinearGradient
        colors={['#c084fc', '#818cf8']}
        start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        style={rookS.accentBar}
      />

      <View style={rookS.content}>
        <View style={rookS.topRow}>
          <View style={rookS.titleBlock}>
            <Text style={rookS.title}>Rookie Path</Text>
            <Text style={rookS.subtitle}>Your First 12 Weeks</Text>
          </View>
          {!isPremium && (
            <View style={rookS.lockPill}>
              <Ionicons name="lock-closed" size={10} color="#c084fc" />
              <Text style={rookS.lockText}>Premium</Text>
            </View>
          )}
        </View>

        <Text style={rookS.desc}>
          Foundation → Development → Strength. A structured 12-week beginner program that takes you from zero to your first real split.
        </Text>

        <View style={rookS.weekRow}>
          {['1-4\nFoundation', '5-8\nDevelopment', '9-12\nStrength'].map((label, i) => (
            <View key={i} style={rookS.weekChip}>
              <Text style={rookS.weekChipText}>{label}</Text>
            </View>
          ))}
        </View>

        <View style={rookS.footer}>
          <View style={rookS.xpPill}>
            <Ionicons name="star" size={11} color="#ffd700" />
            <Text style={rookS.xpText}>+6,000 XP total</Text>
          </View>
          <Text style={rookS.chevron}>
            {isPremium ? 'View Program →' : 'Unlock →'}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const rookS = StyleSheet.create({
  card: {
    borderRadius: 20, borderWidth: 1,
    borderColor: 'rgba(192,132,252,0.25)',
    overflow: 'hidden', flexDirection: 'row',
    marginBottom: 28,
  },
  accentBar: { width: 4 },
  content:   { flex: 1, padding: 16, gap: 10 },
  topRow:    { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  titleBlock: { gap: 1 },
  title:     { fontSize: 17, fontWeight: '900', color: '#ffffff' },
  subtitle:  { fontSize: 12, color: 'rgba(192,132,252,0.80)', fontWeight: '600' },
  lockPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(192,132,252,0.15)',
    borderRadius: 20, borderWidth: 1, borderColor: 'rgba(192,132,252,0.35)',
    paddingHorizontal: 8, paddingVertical: 4,
  },
  lockText:  { fontSize: 10, fontWeight: '800', color: '#c084fc' },
  desc:      { fontSize: 12, color: 'rgba(255,255,255,0.45)', lineHeight: 18 },
  weekRow:   { flexDirection: 'row', gap: 6 },
  weekChip: {
    flex: 1, backgroundColor: 'rgba(192,132,252,0.10)',
    borderRadius: 10, borderWidth: 1, borderColor: 'rgba(192,132,252,0.20)',
    paddingVertical: 6, alignItems: 'center',
  },
  weekChipText: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.60)', textAlign: 'center', lineHeight: 14 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  xpPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  xpText: { fontSize: 11, fontWeight: '700', color: '#ffd700' },
  chevron: { fontSize: 12, fontWeight: '700', color: 'rgba(192,132,252,0.80)' },
});

// ─── Rookie Path Detail Sheet ──────────────────────────────────────────────────

function RookiePathSheet({
  visible, onClose, isPremium,
}: {
  visible: boolean; onClose: () => void; isPremium: boolean;
}) {
  const ty = useSharedValue(700);
  const op = useSharedValue(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      ty.value = withSpring(0, { damping: 22, stiffness: 200 });
      op.value = withTiming(1, { duration: 200 });
    } else {
      ty.value = withTiming(700, { duration: 280, easing: Easing.in(Easing.cubic) });
      op.value = withTiming(0,   { duration: 260 });
      const t = setTimeout(() => setMounted(false), 300);
      return () => clearTimeout(t);
    }
  }, [visible, mounted]);

  const sheetStyle    = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: op.value }));

  if (!mounted) return null;

  // Simulate current user is on week 1
  const currentWeek = 1;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[rpS.backdrop, backdropStyle]} />
        </TouchableWithoutFeedback>

        <Animated.View style={[rpS.sheet, sheetStyle]}>
          <View style={rpS.handle} />

          <View style={rpS.headerRow}>
            <View>
              <Text style={rpS.headerTitle}>Rookie Path</Text>
              <Text style={rpS.headerSub}>Your First 12 Weeks</Text>
            </View>
            <Pressable onPress={onClose} style={rpS.closeBtn}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.50)" />
            </Pressable>
          </View>

          {!isPremium ? (
            // ── Paywall ──────────────────────────────────────────────────────
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={rpS.paywallContent}>
              <View style={rpS.paywallIcon}>
                <Ionicons name="lock-closed" size={36} color="#c084fc" />
              </View>
              <Text style={rpS.paywallTitle}>Premium Feature</Text>
              <Text style={rpS.paywallDesc}>
                Rookie Path is a fully structured 12-week beginner program with progressive overload built in. Unlock it with Redy Premium.
              </Text>
              {[
                '12 weeks of structured programming',
                'Progressive overload built into every session',
                'Phase-based periodization (3 phases)',
                '+6,000 XP total on completion',
                'Plain-English coaching notes each week',
              ].map((feat, i) => (
                <View key={i} style={rpS.featRow}>
                  <Ionicons name="checkmark-circle" size={16} color="#c084fc" />
                  <Text style={rpS.featText}>{feat}</Text>
                </View>
              ))}
              <Pressable
                style={({ pressed }) => [rpS.upgradeBtn, pressed && { opacity: 0.85 }]}
                onPress={onClose}
              >
                <LinearGradient
                  colors={['#c084fc', '#818cf8']}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
                <Ionicons name="star" size={16} color="#ffffff" />
                <Text style={rpS.upgradeBtnText}>Upgrade to Premium</Text>
              </Pressable>
            </ScrollView>
          ) : (
            // ── Week List ─────────────────────────────────────────────────
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={rpS.weekListContent}>
              {ROOKIE_WEEKS.map((w) => {
                const isLocked   = w.week > currentWeek + 1;
                const isCurrent  = w.week === currentWeek;
                const isComplete = w.week < currentWeek;
                const progress   = isComplete ? 1 : isCurrent ? 0.3 : 0;

                return (
                  <View key={w.week} style={[rpS.weekCard, isLocked && rpS.weekCardLocked]}>
                    {/* Progress ring placeholder */}
                    <View style={[rpS.weekRing, isCurrent && rpS.weekRingActive, isComplete && rpS.weekRingDone]}>
                      {isComplete ? (
                        <Ionicons name="checkmark" size={14} color="#3ecf8e" />
                      ) : (
                        <Text style={[rpS.weekNum, isLocked && { color: 'rgba(255,255,255,0.20)' }]}>
                          {w.week}
                        </Text>
                      )}
                    </View>

                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={rpS.weekTopRow}>
                        <Text style={[rpS.weekPhase, isLocked && { color: 'rgba(255,255,255,0.25)' }]}>
                          Week {w.week} — {w.phase}
                        </Text>
                        <View style={rpS.xpMini}>
                          <Ionicons name="star" size={9} color="#ffd700" />
                          <Text style={rpS.xpMiniText}>+{w.xp}</Text>
                        </View>
                      </View>
                      <Text style={[rpS.weekSplit, isLocked && { color: 'rgba(255,255,255,0.18)' }]}>
                        {w.days}× / week · {w.split}
                      </Text>
                      {!isLocked && (
                        <Text style={rpS.weekNote} numberOfLines={2}>{w.note}</Text>
                      )}
                      {isCurrent && (
                        <View style={rpS.progressBar}>
                          <View style={[rpS.progressFill, { width: `${progress * 100}%` as any }]} />
                        </View>
                      )}
                    </View>

                    {isLocked && (
                      <Ionicons name="lock-closed-outline" size={14} color="rgba(255,255,255,0.18)" />
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const rpS = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(4,8,20,0.97)',
    borderTopLeftRadius: 26, borderTopRightRadius: 26,
    borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 20, paddingBottom: 48,
    maxHeight: '90%',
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
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#ffffff' },
  headerSub:   { fontSize: 12, color: 'rgba(192,132,252,0.80)', fontWeight: '600', marginTop: 2 },
  closeBtn: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
  },

  // Paywall
  paywallContent: { paddingTop: 28, paddingBottom: 20, alignItems: 'center' },
  paywallIcon: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: 'rgba(192,132,252,0.15)',
    borderWidth: 1, borderColor: 'rgba(192,132,252,0.30)',
    alignItems: 'center', justifyContent: 'center', marginBottom: 20,
  },
  paywallTitle: { fontSize: 22, fontWeight: '900', color: '#ffffff', marginBottom: 10 },
  paywallDesc: {
    fontSize: 14, color: 'rgba(255,255,255,0.50)', textAlign: 'center',
    lineHeight: 21, marginBottom: 24, paddingHorizontal: 8,
  },
  featRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10, alignSelf: 'flex-start' },
  featText: { fontSize: 14, color: 'rgba(255,255,255,0.70)', fontWeight: '500' },
  upgradeBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderRadius: 16, paddingVertical: 16, paddingHorizontal: 28,
    overflow: 'hidden', marginTop: 24,
    shadowColor: '#c084fc', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45, shadowRadius: 14,
  },
  upgradeBtnText: { fontSize: 16, fontWeight: '800', color: '#ffffff' },

  // Week list
  weekListContent: { paddingTop: 14, paddingBottom: 20 },
  weekCard: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  weekCardLocked: { opacity: 0.55 },
  weekRing: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  weekRingActive: {
    borderColor: '#c084fc',
    backgroundColor: 'rgba(192,132,252,0.12)',
  },
  weekRingDone: {
    borderColor: '#3ecf8e',
    backgroundColor: 'rgba(62,207,142,0.12)',
  },
  weekNum:     { fontSize: 13, fontWeight: '800', color: 'rgba(255,255,255,0.70)' },
  weekTopRow:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weekPhase:   { fontSize: 13, fontWeight: '800', color: '#ffffff' },
  xpMini:      { flexDirection: 'row', alignItems: 'center', gap: 3 },
  xpMiniText:  { fontSize: 10, fontWeight: '700', color: '#ffd700' },
  weekSplit:   { fontSize: 11, color: 'rgba(255,255,255,0.38)', fontWeight: '600' },
  weekNote:    { fontSize: 12, color: 'rgba(255,255,255,0.45)', lineHeight: 17, marginTop: 2 },
  progressBar: {
    height: 3, backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 2, marginTop: 6, overflow: 'hidden',
  },
  progressFill: {
    height: 3, backgroundColor: '#c084fc', borderRadius: 2,
  },
});

// ─── Template Card ─────────────────────────────────────────────────────────────

function TemplateCard({
  template, onPress,
}: {
  template: WorkoutTemplateWithExercises;
  onPress: () => void;
}) {
  const lastUsed = template.last_performed
    ? relativeDate(template.last_performed)
    : 'Never used';

  return (
    <Pressable
      style={({ pressed }) => [tcS.card, pressed && { opacity: 0.82 }]}
      onPress={onPress}
    >
      <LinearGradient
        colors={['rgba(74,144,226,0.14)', 'rgba(74,144,226,0.04)']}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill} pointerEvents="none"
      />
      <View style={tcS.topRow}>
        <View style={tcS.iconBox}>
          <Ionicons name="barbell-outline" size={14} color="#4a90e2" />
        </View>
        <Ionicons name="chevron-forward" size={12} color="rgba(255,255,255,0.20)" />
      </View>
      <Text style={tcS.name} numberOfLines={2}>{template.name}</Text>
      <Text style={tcS.meta}>
        {template.exercises.length} exercise{template.exercises.length !== 1 ? 's' : ''}{' '}
        · {estDuration(template.exercises.length)}
      </Text>
      <Text style={tcS.lastUsed}>{lastUsed}</Text>
    </Pressable>
  );
}

const tcS = StyleSheet.create({
  card: {
    width: CARD_W,
    backgroundColor: 'rgba(0,0,0,0.50)',
    borderRadius: 18, borderWidth: 1,
    borderColor: 'rgba(74,144,226,0.30)',
    padding: 14, overflow: 'hidden', gap: 6,
  },
  topRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  iconBox: {
    width: 28, height: 28, borderRadius: 9,
    backgroundColor: 'rgba(74,144,226,0.16)',
    alignItems: 'center', justifyContent: 'center',
  },
  name:     { fontSize: 14, fontWeight: '800', color: '#ffffff', lineHeight: 18 },
  meta:     { fontSize: 11, color: 'rgba(255,255,255,0.40)', fontWeight: '600' },
  lastUsed: { fontSize: 10, color: 'rgba(255,255,255,0.24)', marginTop: 4 },
});

// ─── Plus Card ─────────────────────────────────────────────────────────────────

function PlusCard({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [pcS.card, pressed && { opacity: 0.80 }]}
      onPress={onPress}
    >
      <View style={pcS.circle}>
        <Ionicons name="add" size={24} color="#4a90e2" />
      </View>
      <Text style={pcS.label}>New Workout</Text>
    </Pressable>
  );
}

const pcS = StyleSheet.create({
  card: {
    width: CARD_W,
    borderRadius: 18, borderWidth: 1.5,
    borderColor: 'rgba(74,144,226,0.25)',
    borderStyle: 'dashed',
    alignItems: 'center', justifyContent: 'center',
    gap: 10, paddingVertical: 24,
  },
  circle: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(74,144,226,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  label: { fontSize: 12, fontWeight: '700', color: 'rgba(74,144,226,0.70)' },
});

// ─── Session Summary Sheet ─────────────────────────────────────────────────────

function SessionSummarySheet({
  log, visible, onClose,
}: {
  log:     WorkoutLog | null;
  visible: boolean;
  onClose: () => void;
}) {
  const ty = useSharedValue(700);
  const op = useSharedValue(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      ty.value = withSpring(0, { damping: 22, stiffness: 200 });
      op.value = withTiming(1, { duration: 200 });
    } else {
      ty.value = withTiming(700, { duration: 280, easing: Easing.in(Easing.cubic) });
      op.value = withTiming(0,   { duration: 260 });
      const t = setTimeout(() => setMounted(false), 300);
      return () => clearTimeout(t);
    }
  }, [visible, mounted]);

  const sheetStyle    = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: op.value }));

  if (!mounted || !log) return null;

  const date    = log.logged_at ? fullDate(log.logged_at) : '—';
  const dur     = log.duration  ? fmtDuration(log.duration) : null;
  const vol     = log.total_volume ?? 0;
  const detail: LogExerciseDetail[] = Array.isArray(log.sets_detail) ? log.sets_detail : [];
  const prCount = detail.reduce((n, ex) => n + ex.sets.filter(s => s.is_pr).length, 0);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[ssS.backdrop, backdropStyle]} />
        </TouchableWithoutFeedback>

        <Animated.View style={[ssS.sheet, sheetStyle]}>
          <View style={ssS.handle} />

          <View style={ssS.headerRow}>
            <View style={ssS.headerInfo}>
              <Text style={ssS.headerName} numberOfLines={1}>{log.workout_name}</Text>
              <Text style={ssS.headerMeta}>
                {date}{dur ? ` · ${dur}` : ''}
              </Text>
            </View>
            <Pressable onPress={onClose} style={ssS.closeBtn}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.50)" />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={ssS.scrollContent}>
            <View style={ssS.statsRow}>
              {([
                { val: vol > 0 ? fmtVolume(vol) : '—',
                  label: 'Volume', green: false },
                { val: String(log.exercises ?? detail.length),
                  label: 'Exercises', green: false },
                { val: prCount > 0 ? `${prCount} PR${prCount > 1 ? 's' : ''}` : '—',
                  label: 'PRs', green: prCount > 0 },
              ] as const).map((item, i, arr) => (
                <View key={item.label} style={ssS.statGroup}>
                  <Text style={[ssS.statVal, item.green && { color: '#3ecf8e' }]}>
                    {item.val}
                  </Text>
                  <Text style={ssS.statLabel}>{item.label}</Text>
                  {i < arr.length - 1 && <View style={ssS.statDiv} />}
                </View>
              ))}
            </View>

            {vol > 0 && (
              <Text style={ssS.funText}>
                That's {funComparison(vol)} lifted this session.
              </Text>
            )}

            {detail.length > 0 ? (
              <>
                <Text style={ssS.sectionTitle}>EXERCISE BREAKDOWN</Text>
                {detail.map((ex, ei) => (
                  <View key={`${ex.exercise_id}-${ei}`} style={ssS.exCard}>
                    <View style={ssS.exHeader}>
                      <Text style={ssS.exName}>{ex.name}</Text>
                      <Text style={ssS.exMuscle}>{ex.muscle}</Text>
                    </View>
                    {ex.sets.map((set, si) => (
                      <View key={si} style={ssS.setLine}>
                        <Text style={ssS.setNum}>{si + 1}</Text>
                        <Text style={[ssS.setVal, set.is_pr && ssS.setValPR]}>
                          {formatSet(set.weight, set.reps, set.r_weight, set.r_reps)}
                        </Text>
                        {set.is_pr && (
                          <View style={ssS.prBadge}>
                            <Text style={ssS.prBadgeText}>PR</Text>
                          </View>
                        )}
                      </View>
                    ))}
                  </View>
                ))}
              </>
            ) : (
              <View style={ssS.noDetail}>
                <Text style={ssS.noDetailText}>
                  Detailed breakdown not available for this session.
                </Text>
              </View>
            )}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const ssS = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.60)' },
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
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  headerInfo:  { flex: 1 },
  headerName:  { fontSize: 17, fontWeight: '800', color: '#ffffff' },
  headerMeta:  { fontSize: 12, color: 'rgba(255,255,255,0.38)', marginTop: 3 },
  closeBtn: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
  },
  scrollContent: { paddingBottom: 20 },
  statsRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    marginTop: 16, marginBottom: 14, overflow: 'hidden',
  },
  statGroup:  { flex: 1, alignItems: 'center', paddingVertical: 13, position: 'relative' },
  statVal:    { fontSize: 16, fontWeight: '800', color: '#ffffff', marginBottom: 3 },
  statLabel:  { fontSize: 9, color: 'rgba(255,255,255,0.35)', fontWeight: '600', letterSpacing: 0.5 },
  statDiv:    { position: 'absolute', right: 0, top: '15%', bottom: '15%', width: 1, backgroundColor: 'rgba(255,255,255,0.08)' },
  funText: {
    fontSize: 12, color: 'rgba(255,255,255,0.38)',
    textAlign: 'center', fontStyle: 'italic', marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.28)',
    letterSpacing: 1.5, marginBottom: 10,
  },
  exCard: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)',
    padding: 12, marginBottom: 8,
  },
  exHeader:    { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  exName:      { flex: 1, fontSize: 13, fontWeight: '800', color: '#ffffff' },
  exMuscle:    { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.35)' },
  setLine:     { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  setNum:      { width: 16, fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.25)', textAlign: 'center' },
  setVal:      { flex: 1, fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.65)' },
  setValPR:    { color: '#3ecf8e' },
  prBadge:     { backgroundColor: 'rgba(62,207,142,0.15)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  prBadgeText: { fontSize: 9, fontWeight: '800', color: '#3ecf8e', letterSpacing: 0.5 },
  noDetail:     { alignItems: 'center', paddingVertical: 30 },
  noDetailText: { fontSize: 13, color: 'rgba(255,255,255,0.25)', textAlign: 'center' },
});

// ─── Recent Session Row ────────────────────────────────────────────────────────

function RecentRow({
  log, onPress, onMenu,
}: {
  log:     WorkoutLog;
  onPress: () => void;
  onMenu:  () => void;
}) {
  const date = log.logged_at    ? relativeDate(log.logged_at)    : '—';
  const dur  = log.duration     ? fmtDuration(log.duration)      : null;
  const vol  = log.total_volume ? fmtVolume(log.total_volume)    : null;

  return (
    <Pressable
      style={({ pressed }) => [rrS.row, pressed && { opacity: 0.75 }]}
      onPress={onPress}
    >
      <View style={rrS.iconBox}>
        <Ionicons name="barbell-outline" size={16} color="#4a90e2" />
      </View>
      <View style={rrS.info}>
        <Text style={rrS.name} numberOfLines={1}>{log.workout_name}</Text>
        <Text style={rrS.meta}>
          {date}{dur ? ` · ${dur}` : ''}{vol ? ` · ${vol}` : ''}
        </Text>
      </View>
      <Pressable
        style={rrS.menuBtn}
        hitSlop={8}
        onPress={e => { e.stopPropagation(); onMenu(); }}
      >
        <Ionicons name="ellipsis-horizontal" size={16} color="rgba(255,255,255,0.30)" />
      </Pressable>
    </Pressable>
  );
}

const rrS = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  iconBox: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(74,144,226,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  info:    { flex: 1 },
  name:    { fontSize: 14, fontWeight: '700', color: '#ffffff' },
  meta:    { fontSize: 11, color: 'rgba(255,255,255,0.35)', marginTop: 2 },
  menuBtn: { padding: 6 },
});

// ─── Train Screen ──────────────────────────────────────────────────────────────

export default function TrainScreen() {
  const { userId } = useAuth();
  const uid = userId ?? '';
  const { loadTemplate, confirmStartNew, endWorkout } = useWorkout();

  const [templates,        setTemplates]        = useState<WorkoutTemplateWithExercises[]>([]);
  const [recentSessions,   setRecentSessions]   = useState<WorkoutLog[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [selectedLog,      setSelectedLog]      = useState<WorkoutLog | null>(null);
  const [sheetVisible,     setSheetVisible]     = useState(false);
  const [rookieVisible,    setRookieVisible]    = useState(false);

  const loadRecent = useCallback(() => {
    fetchRecentWorkoutLogs(uid, 3)
      .then(setRecentSessions)
      .catch(() => {});
  }, [uid]);

  // Refresh whenever the tab comes into view (e.g. right after finishing a workout)
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    let cancelled = false;
    Promise.all([
      fetchWorkoutTemplates(uid),
      fetchRecentWorkoutLogs(uid, 3),
    ])
      .then(([tpls, logs]) => {
        if (cancelled) return;
        setTemplates(tpls);
        setRecentSessions(logs);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoadingTemplates(false); });
    return () => { cancelled = true; };
  }, [uid]));

  const startNew = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.push('/workout');
  };

  const startQuickStart = (template: QuickStartTemplate) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    confirmStartNew(() => { void launchQuickStart(template); });
  };

  const launchQuickStart = async (template: QuickStartTemplate) => {

    // Build ghost-number map from the most recent session with this kit name
    type GhostEntry = { weight: string; reps: string; unilateral?: boolean };
    const ghostMap: Record<string, GhostEntry> = {};
    try {
      const prev = await fetchLastWorkoutLogByName(uid, template.name);
      if (prev?.sets_detail) {
        for (const ex of prev.sets_detail as LogExerciseDetail[]) {
          const best = (ex.sets as Array<{ weight: string; reps: string }>).reduce<GhostEntry | null>(
            (b, s) => (!s.weight ? b : !b ? s : parseFloat(s.weight) >= parseFloat(b.weight) ? s : b),
            null,
          );
          if (best) ghostMap[ex.name.toLowerCase()] = { ...best, unilateral: ex.unilateral };
        }
      }
    } catch { /* ignore — ghost numbers are optional */ }

    loadTemplate(
      template.exercises.map(ex => {
        const ghost = ghostMap[ex.name.toLowerCase()];
        return {
          exId:       ex.exId,
          name:       ex.name,
          muscle:     ex.muscle,
          prevWeight: ghost?.weight ?? '',
          prevReps:   ghost?.reps   ?? '',
          setCount:   ex.sets,
          unilateral: ghost?.unilateral,
        };
      }),
      template.name,
      null,
    );

    router.push('/workout');
  };

  const openTemplate = (tpl: WorkoutTemplateWithExercises) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    confirmStartNew(() => {
      endWorkout();
      router.push(`/workout?templateId=${tpl.id}`);
    });
  };

  const openSummary = useCallback((log: WorkoutLog) => {
    setSelectedLog(log);
    setSheetVisible(true);
  }, []);

  const openMenu = useCallback((log: WorkoutLog) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert(
      log.workout_name,
      log.logged_at
        ? new Date(log.logged_at).toLocaleDateString('en-US', {
            weekday: 'short', month: 'short', day: 'numeric',
          })
        : undefined,
      [
        { text: 'View Summary', onPress: () => openSummary(log) },
        {
          text: 'Delete Session',
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              'Delete this workout?',
              'This cannot be undone.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: async () => {
                    if (!log.id) return;
                    try {
                      await deleteWorkoutLog(log.id);
                      loadRecent();
                    } catch {
                      Alert.alert('Error', 'Could not delete session.');
                    }
                  },
                },
              ],
            ),
        },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  }, [openSummary, loadRecent]);

  return (
    <View style={s.root}>
      <AppBackground />

      <SessionSummarySheet
        log={selectedLog}
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
      />

      <RookiePathSheet
        visible={rookieVisible}
        onClose={() => setRookieVisible(false)}
        isPremium={false}
      />

      <SafeAreaView style={s.safe}>

        {/* ── Header ─────────────────────────────────────────────────────────── */}
        <View style={s.header}>
          <View>
            <Text style={s.title}>Train</Text>
            <Text style={s.date}>{TODAY_STR}</Text>
          </View>
          <View style={s.streakBadge}>
            <Text style={s.streakFlame}>🔥</Text>
            <Text style={s.streakNum}>7</Text>
            <Text style={s.streakLabel}>day streak</Text>
          </View>
        </View>

        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
        >

          {/* ── Quick Start ─────────────────────────────────────────────────── */}
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>QUICK START</Text>
            <View style={s.freePill}>
              <Text style={s.freePillText}>FREE</Text>
            </View>
          </View>
          <Text style={s.sectionHint}>
            4 pre-built kits — tap and go. No setup needed.
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.hScroll}
            contentContainerStyle={s.hScrollContent}
          >
            {QUICK_START_TEMPLATES.map(tpl => (
              <QuickStartCard
                key={tpl.id}
                template={tpl}
                onPress={() => startQuickStart(tpl)}
                onEdit={() => startQuickStart(tpl)}
              />
            ))}
          </ScrollView>

          {/* ── Rookie Path ──────────────────────────────────────────────────── */}
          <View style={[s.sectionHeader, { marginTop: 4 }]}>
            <Text style={s.sectionTitle}>PROGRAMS</Text>
          </View>

          <RookiePathCard onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setRookieVisible(true);
          }} />

          {/* ── My Workouts ──────────────────────────────────────────────────── */}
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>MY WORKOUTS</Text>
            {templates.length > 0 && (
              <View style={s.countBadge}>
                <Text style={s.countText}>{templates.length}</Text>
              </View>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.hScroll}
            contentContainerStyle={s.hScrollContent}
          >
            {!loadingTemplates && templates.length === 0 ? (
              <View style={s.emptyTemplates}>
                <Text style={s.emptyTemplatesText}>No saved workouts yet</Text>
              </View>
            ) : (
              templates.map(tpl => (
                <TemplateCard key={tpl.id} template={tpl} onPress={() => openTemplate(tpl)} />
              ))
            )}
            <PlusCard onPress={startNew} />
          </ScrollView>

          {/* ── Start New Workout ────────────────────────────────────────────── */}
          <Pressable
            style={({ pressed }) => [s.startBtn, pressed && { opacity: 0.85 }]}
            onPress={startNew}
          >
            <LinearGradient
              colors={['rgba(74,144,226,0.90)', 'rgba(94,92,230,0.90)']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={s.startIcon}>
              <Ionicons name="add" size={22} color="#ffffff" />
            </View>
            <Text style={s.startText}>Start New Workout</Text>
          </Pressable>

          {/* ── Recent Sessions ──────────────────────────────────────────────── */}
          <View style={[s.sectionHeader, { marginTop: 4 }]}>
            <Text style={s.sectionTitle}>RECENT SESSIONS</Text>
          </View>

          {recentSessions.length === 0 ? (
            <View style={s.emptyState}>
              <Ionicons name="barbell-outline" size={32} color="rgba(255,255,255,0.12)" />
              <Text style={s.emptyText}>No workouts logged yet</Text>
              <Text style={s.emptyHint}>Complete a session and it will appear here</Text>
            </View>
          ) : (
            <View style={s.glassCard}>
              <LinearGradient
                colors={['rgba(255,255,255,0.04)', 'rgba(0,0,0,0.00)']}
                start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill} pointerEvents="none"
              />
              {recentSessions.map((log, i) => (
                <View
                  key={log.id ?? i}
                  style={i === recentSessions.length - 1 ? { borderBottomWidth: 0 } : undefined}
                >
                  <RecentRow
                    log={log}
                    onPress={() => openSummary(log)}
                    onMenu={() => openMenu(log)}
                  />
                </View>
              ))}
            </View>
          )}

        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root:  { flex: 1 },
  safe:  { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 130 },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10,
  },
  title: { fontSize: 28, fontWeight: '800', color: '#ffffff', letterSpacing: 0.5 },
  date:  { fontSize: 13, color: 'rgba(255,255,255,0.32)', marginTop: 2 },

  streakBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(255,107,107,0.14)',
    borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,107,107,0.30)',
    paddingHorizontal: 12, paddingVertical: 7,
  },
  streakFlame: { fontSize: 14 },
  streakNum:   { fontSize: 16, fontWeight: '800', color: '#ff6b6b' },
  streakLabel: { fontSize: 11, color: 'rgba(255,255,255,0.45)', fontWeight: '600' },

  sectionHeader:  { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  sectionTitle:   { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.28)', letterSpacing: 1.5 },
  sectionHint:    { fontSize: 12, color: 'rgba(255,255,255,0.30)', marginBottom: 14 },
  countBadge: {
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20,
    backgroundColor: 'rgba(74,144,226,0.15)',
  },
  countText: { fontSize: 11, fontWeight: '700', color: '#4a90e2' },
  freePill: {
    paddingHorizontal: 7, paddingVertical: 2, borderRadius: 20,
    backgroundColor: 'rgba(62,207,142,0.15)',
    borderWidth: 1, borderColor: 'rgba(62,207,142,0.30)',
  },
  freePillText: { fontSize: 9, fontWeight: '800', color: '#3ecf8e', letterSpacing: 0.8 },

  hScroll:        { marginBottom: 24, overflow: 'visible' },
  hScrollContent: { gap: 12, paddingRight: 20, alignItems: 'stretch' },
  emptyTemplates:     { width: SW - 40 - CARD_W - 12, justifyContent: 'center' },
  emptyTemplatesText: { fontSize: 13, color: 'rgba(255,255,255,0.25)' },

  startBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderRadius: 18, paddingVertical: 18, paddingHorizontal: 22,
    overflow: 'hidden', marginBottom: 28,
    shadowColor: '#4a90e2', shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 18,
  },
  startIcon: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.20)',
    alignItems: 'center', justifyContent: 'center',
  },
  startText: { fontSize: 17, fontWeight: '800', color: '#ffffff', letterSpacing: 0.3 },

  glassCard: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 20, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 16, overflow: 'hidden', marginBottom: 14,
  },

  emptyState: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  emptyText:  { fontSize: 14, color: 'rgba(255,255,255,0.25)' },
  emptyHint:  { fontSize: 12, color: 'rgba(255,255,255,0.14)', textAlign: 'center' },
});
