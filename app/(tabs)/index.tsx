/**
 * Today: the three scores at a glance, one-tap logging for food, a workout and
 * sleep, the suggested workout, fuel, what moved the recovery score and body weight.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { DONE_BAR_ID, KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { useLogSheets } from '@/components/log/LogSheets';
import { useWorkoutLauncher } from '@/components/log/useWorkoutLauncher';
import { SaveToast, type ToastStatus } from '@/components/SaveToast';
import { AccountSheet } from '@/components/today/AccountSheet';
import { LevelUpOverlay, type LevelUpInfo } from '@/components/today/LevelUpOverlay';
import { StepsRow } from '@/components/today/StepsRow';
import { WorkoutPickerSheet } from '@/components/today/WorkoutPickerSheet';
import { Button, Meter, Panel, PressableScale, SectionLabel, Txt, type IconName, type Tone } from '@/components/ui';
import { Ambient } from '@/components/ui/Ambient';
import { GlassFill } from '@/components/ui/Glass';
import { useTabBarSpace } from '@/components/ui/useTabBarSpace';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import {
  fetchLatestRecoveryLog,
  fetchProfile,
  fetchTodayFoodLogs,
  fetchTotalXP,
  insertXPLog,
  logWeight,
  upsertProfile,
  type RecoveryLog,
} from '@/lib/database';
import { claimRecentLinkUpXP } from '@/lib/linkUp';
import { DEFAULT_TARGETS } from '@/lib/nutritionTargets';
import { refreshProgress, useProgress } from '@/lib/progressData';
import { suggestKit } from '@/lib/suggestWorkout';
import { emitUIEvent } from '@/lib/uiEvents';
import { kgToLbs, lbsToKg, weightLabel, type UnitSystem } from '@/lib/unitSystem';
import { useWorkout } from '@/lib/workoutContext';
import { levelFromXP, rankForLevel } from '@/lib/xp';
import { font, haptic, layout, makeStyles, minHit, radius, space, useTheme } from '@/theme';

const TRAINING_SETS_TARGET = 20; // sets per day that fills the Training meter
const GOAL_SOURCES = ['recovery', 'nutrition', 'training'] as const;
const GOAL_LABELS = ['Recovery', 'Food', 'Training'] as const;

/** Storage key for today's completed goals: one per user per local calendar day. */
function goalsKey(uid: string): string {
  const d = new Date();
  return `redy_goals_${uid}_${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// ─── Level ring ────────────────────────────────────────────────────────────────

const RING = 20;
const RING_STROKE = 3;
const RING_R = (RING - RING_STROKE) / 2;
const RING_LEN = 2 * Math.PI * RING_R;

/** Small ring in the header chip: how far through the current level you are. */
function LevelRing({ progress }: { progress: number }) {
  const { c } = useTheme();
  const p = Math.min(Math.max(progress || 0, 0), 1);
  return (
    <Svg width={RING} height={RING}>
      <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke={c.meterOff} strokeWidth={RING_STROKE} fill="none" />
      <Circle
        cx={RING / 2} cy={RING / 2} r={RING_R}
        stroke={c.meterOn} strokeWidth={RING_STROKE} fill="none" strokeLinecap="round"
        strokeDasharray={`${RING_LEN * p} ${RING_LEN}`}
        transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
      />
    </Svg>
  );
}

// ─── Score row ─────────────────────────────────────────────────────────────────

function ScoreRow({
  icon, label, sub, value, unit, pct, onPress, hint, divider = true,
}: {
  icon: IconName; label: string; sub: string; value: string; unit?: string;
  pct: number; onPress: () => void; hint: string; divider?: boolean;
}) {
  const { c } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}. ${sub}.`}
      accessibilityHint={hint}
      style={{ paddingVertical: space.md + 2, gap: space.sm, borderBottomWidth: divider ? 1 : 0, borderBottomColor: c.line }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Ionicons name={icon} size={22} color={c.accentFg} style={{ width: 24 }} />
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong">{label}</Txt>
          <Txt variant="caption" tone="muted" numberOfLines={1}>{sub}</Txt>
        </View>
        <Txt variant="num">
          {value}{!!unit && <Txt variant="caption" tone="muted"> {unit}</Txt>}
        </Txt>
        <Ionicons name="chevron-forward" size={16} color={c.textMuted} />
      </View>
      <View style={{ marginLeft: 24 + space.md, marginRight: 16 + space.md }}>
        <Meter value={pct} />
      </View>
    </PressableScale>
  );
}

// ─── What moved the recovery score ─────────────────────────────────────────────

type Impact = 'up' | 'flat' | 'down';
const IMPACT: Record<Impact, { icon: IconName; tone: Tone }> = {
  up: { icon: 'arrow-up', tone: 'accent' },
  flat: { icon: 'remove', tone: 'muted' },
  down: { icon: 'arrow-down', tone: 'warn' },
};

function FactorRow({ icon, label, value, note, impact }: {
  icon: IconName; label: string; value: string; note: string; impact: Impact;
}) {
  const { c } = useTheme();
  const { icon: arrow, tone } = IMPACT[impact];
  const toneHex = tone === 'accent' ? c.accentFg : tone === 'warn' ? c.warn : c.textMuted;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: c.line }}>
      <Ionicons name={icon} size={22} color={c.accentFg} style={{ width: 24 }} />
      <View style={{ flex: 1 }}>
        <Txt variant="bodyStrong">{label}</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
          <Ionicons name={arrow} size={13} color={toneHex} />
          <Txt variant="caption" tone={tone}>{note}</Txt>
        </View>
      </View>
      <Txt variant="num">{value}</Txt>
    </View>
  );
}

function ScoreFactors({ latestRecovery, proteinToday, proteinTarget }: {
  latestRecovery: RecoveryLog | null; proteinToday: number; proteinTarget: number;
}) {
  const sleep = latestRecovery?.sleep_hours ?? null;
  const sleepText = sleep === null ? '—' : `${Math.floor(sleep)}h${sleep % 1 ? ` ${Math.round((sleep % 1) * 60)}m` : ''}`;
  const proteinPct = proteinTarget > 0 ? proteinToday / proteinTarget : 0;

  const sleepNote: { note: string; impact: Impact } =
    sleep === null ? { note: 'Log it in your daily check-in', impact: 'flat' }
    : sleep >= 8 ? { note: 'Helped your score', impact: 'up' }
    : sleep >= 7 ? { note: 'Close to the 8 h mark', impact: 'flat' }
    : { note: 'Lowered your score', impact: 'down' };

  const proteinNote: { note: string; impact: Impact } =
    proteinPct >= 1 ? { note: 'Target hit', impact: 'up' }
    : proteinPct >= 0.8 ? { note: 'Almost on target', impact: 'flat' }
    : { note: proteinToday === 0 ? 'Log your meals' : 'Room to improve', impact: 'down' };

  return (
    <Panel style={{ paddingVertical: space.sm }}>
      <SectionLabel style={{ marginTop: space.sm }}>Behind your recovery score</SectionLabel>
      <FactorRow icon="moon-outline" label="Sleep" value={sleepText} {...sleepNote} />
      <FactorRow icon="nutrition-outline" label="Protein" value={`${proteinToday} / ${proteinTarget} g`} {...proteinNote} />
      <StepsRow />
    </Panel>
  );
}

// ─── Today ─────────────────────────────────────────────────────────────────────

export default function TodayScreen() {
  const { userId, session } = useAuth();
  const { c } = useTheme();
  const s = useStyles();
  const tabBarSpace = useTabBarSpace();
  const uid = userId ?? '';
  const { isActive } = useWorkout();
  const { openCheckIn } = useLogSheets();
  const launcher = useWorkoutLauncher();

  const [unitSystem, setUnitSystem] = useState<UnitSystem>('imperial');
  const [currentWeight, setCurrentWeight] = useState('');
  const [goalWeight, setGoalWeight] = useState('');
  const [totalXP, setTotalXP] = useState(0);
  const [goalDone, setGoalDone] = useState([false, false, false]);
  const [levelUp, setLevelUp] = useState<LevelUpInfo | null>(null);
  const [recoveryScore, setRecoveryScore] = useState<number | null>(null);
  const [kcalToday, setKcalToday] = useState<number | null>(null);
  const [weightStatus, setWeightStatus] = useState<ToastStatus>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  // Shared history: targets, today's sets and macros, latest check-in
  const { data: progress, status } = useProgress();
  const targets = progress?.targets ?? DEFAULT_TARGETS;
  const setsToday = progress?.today.sets ?? 0;

  // Today's suggested workout, from real history
  const suggestion = useMemo(() => suggestKit(progress?.workouts ?? []), [progress?.workouts]);

  const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const level = levelFromXP(totalXP);
  const rank = rankForLevel(level.level);
  const initial = session?.user?.email?.[0]?.toUpperCase() ?? '';

  // ── Restore today's completed goals (so XP can't be claimed twice) ─────────
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    AsyncStorage.getItem(goalsKey(uid))
      .then(raw => setGoalDone(raw ? JSON.parse(raw) : [false, false, false]))
      .catch(() => {});
  }, [uid]));

  // ── Load live data whenever the screen comes into view ─────────────────────
  const weightsLoaded = useRef(false);
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    void refreshProgress(uid);
    // Link Up rewards that unlocked after you left (for example a partner PR'd later)
    claimRecentLinkUpXP().then(got => {
      if (got > 0) { setTotalXP(prev => prev + got); void refreshProgress(uid); }
    });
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
        const sys = (profile?.unit_system ?? 'imperial') as UnitSystem;
        if (profile?.unit_system) setUnitSystem(sys);
        // Only fill the weight fields on first load so a refresh never overwrites typing
        if (!weightsLoaded.current) {
          if (profile?.current_weight) setCurrentWeight(String(sys === 'metric' ? lbsToKg(profile.current_weight) : profile.current_weight));
          if (profile?.goal_weight) setGoalWeight(String(sys === 'metric' ? lbsToKg(profile.goal_weight) : profile.goal_weight));
          weightsLoaded.current = true;
        }
        if (recovery) setRecoveryScore(recovery.score);
        setTotalXP(prev => Math.max(prev, xp));
        setKcalToday(foodLogs.length > 0 ? foodLogs.reduce((sum, f) => sum + f.calories, 0) : null);
      } catch { /* network error: keep what is on screen */ }
    })();
    return () => { cancelled = true; };
  }, [uid]));

  // ── Actions ────────────────────────────────────────────────────────────────
  const logFood = useCallback(() => {
    router.navigate('/food');
    // Food logging lives on the Food tab: go there and open its search
    setTimeout(() => emitUIEvent('food:search'), 400);
  }, []);

  const logWorkout = useCallback(() => {
    if (isActive) launcher.resume();
    else setPickerOpen(true);
  }, [isActive, launcher]);

  const claimGoal = useCallback((idx: number) => {
    if (!requireAccount(uid, 'goal')) return;
    if (goalDone[idx]) return; // already claimed today
    haptic('success');
    const newXP = totalXP + 100;
    const newLevel = levelFromXP(newXP).level;

    setGoalDone(prev => {
      const next = [...prev]; next[idx] = true;
      if (uid) AsyncStorage.setItem(goalsKey(uid), JSON.stringify(next)).catch(() => {});
      return next;
    });
    setTotalXP(newXP);
    if (newLevel > levelFromXP(totalXP).level) setLevelUp({ level: newLevel, rank: rankForLevel(newLevel).title });

    // Persist XP in the background
    if (uid) insertXPLog({ user_id: uid, amount: 100, source: `goal_${GOAL_SOURCES[idx]}` }).catch(() => {});
  }, [totalXP, uid, goalDone]);

  const saveWeight = useCallback(async (field: 'current' | 'goal') => {
    const num = parseFloat(field === 'current' ? currentWeight : goalWeight);
    if (isNaN(num) || num <= 0 || !uid) return;
    const lbs = unitSystem === 'metric' ? kgToLbs(num) : num;
    setWeightStatus('saving');
    try {
      if (field === 'current') await logWeight(uid, lbs);
      else await upsertProfile({ id: uid, goal_weight: lbs });
      void refreshProgress(uid);
      setWeightStatus('saved');
    } catch {
      setWeightStatus('error');
    } finally {
      setTimeout(() => setWeightStatus(null), 2000);
    }
  }, [currentWeight, goalWeight, unitSystem, uid]);

  const dismissLevelUp = useCallback(() => setLevelUp(null), []);

  // ── Derived display values ─────────────────────────────────────────────────
  const recoverySub =
    recoveryScore === null ? 'Do your daily check-in'
    : recoveryScore >= 8 ? 'Excellent, ready for a hard session'
    : recoveryScore >= 6 ? 'Good, ready to train'
    : 'Low, consider a lighter day';
  const foodSub = kcalToday === null
    ? 'Log your meals today'
    : `${Math.round(kcalToday / targets.kcal * 100)}% of your ${targets.kcal.toLocaleString()} cal target`;
  const trainSub = setsToday > 0 ? `${setsToday} set${setsToday === 1 ? '' : 's'} logged today` : 'Start a workout to track';

  const kit = suggestion.kit;
  const todayKcal = progress?.today.kcal ?? 0;
  const macros = [
    { label: 'Protein', value: progress?.today.protein ?? 0, target: targets.protein },
    { label: 'Carbs', value: progress?.today.carbs ?? 0, target: targets.carbs },
    { label: 'Fat', value: progress?.today.fat ?? 0, target: targets.fat },
  ];

  return (
    <View style={s.root}>
      <Ambient />
      <KeyboardDoneBar />
      <WorkoutPickerSheet visible={pickerOpen} onClose={() => setPickerOpen(false)} suggested={kit} />
      <AccountSheet visible={accountOpen} onClose={() => setAccountOpen(false)} />

      <SafeAreaView style={s.safe} edges={['top', 'left', 'right']}>
        {/* ── Header ──────────────────────────────────────────────────────── */}
        <View style={s.header}>
          <View style={{ flex: 1 }}>
            <SectionLabel>{dateLabel}</SectionLabel>
            <Txt variant="display" accessibilityRole="header">Today</Txt>
          </View>
          <PressableScale
            onPress={() => router.navigate('/progress')}
            haptic="select"
            accessibilityLabel={`Level ${level.level}, ${rank.title}. ${Math.round(level.progress * 100)}% to the next level.`}
            accessibilityHint="Opens Progress"
            style={s.levelChip}
          >
            <LevelRing progress={level.progress} />
            <Txt variant="subStrong" maxFontSizeMultiplier={1.3}>Level {level.level}</Txt>
          </PressableScale>
          <PressableScale
            onPress={() => { if (requireAccount(uid, 'profile')) setAccountOpen(true); }}
            haptic="light"
            accessibilityLabel="Account"
            style={s.avatar}
          >
            {initial
              ? <Txt variant="subStrong">{initial}</Txt>
              : <Ionicons name="person-outline" size={20} color={c.text} />}
          </PressableScale>
        </View>

        <ScrollView
          style={s.safe}
          contentContainerStyle={[s.content, { paddingBottom: space.xxxl + tabBarSpace }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {status === 'error' && !progress && (
            <Panel style={{ gap: space.md }}>
              <Txt variant="bodyStrong">Couldn&apos;t load your day</Txt>
              <Txt variant="sub" tone="muted">Check your connection, then try again.</Txt>
              <Button label="Try again" variant="secondary" size="md" icon="refresh" onPress={() => { void refreshProgress(uid); }} />
            </Panel>
          )}

          {/* ── The three scores ──────────────────────────────────────────── */}
          <Panel style={{ paddingVertical: space.xs }}>
            <ScoreRow
              icon="moon-outline" label="Recovery" sub={recoverySub}
              value={recoveryScore !== null ? String(recoveryScore) : '—'} unit={recoveryScore !== null ? '/ 10' : undefined}
              pct={recoveryScore !== null ? recoveryScore / 10 : 0}
              hint="Opens the daily check-in" onPress={openCheckIn}
            />
            <ScoreRow
              icon="restaurant-outline" label="Food" sub={foodSub}
              value={kcalToday !== null ? kcalToday.toLocaleString() : '—'} unit={`/ ${targets.kcal.toLocaleString()} cal`}
              pct={kcalToday !== null ? kcalToday / targets.kcal : 0}
              hint="Opens Food" onPress={() => router.navigate('/food')}
            />
            <ScoreRow
              icon="barbell-outline" label="Training" sub={trainSub}
              value={setsToday > 0 ? String(setsToday) : '—'} unit={`/ ${TRAINING_SETS_TARGET} sets`}
              pct={setsToday / TRAINING_SETS_TARGET}
              hint="Opens Train" onPress={() => router.navigate('/train')} divider={false}
            />
          </Panel>

          {/* ── One-tap logging ───────────────────────────────────────────── */}
          <View style={s.logRow}>
            {([
              { label: 'Food', icon: 'restaurant-outline', onPress: logFood, a11y: 'Log food' },
              { label: isActive ? 'Resume' : 'Workout', icon: 'barbell-outline', onPress: logWorkout, a11y: isActive ? 'Resume workout' : 'Log a workout' },
              { label: 'Sleep', icon: 'moon-outline', onPress: openCheckIn, a11y: 'Log sleep in the daily check-in' },
            ] as const).map(b => (
              <PressableScale key={b.a11y} onPress={b.onPress} haptic="light" accessibilityLabel={b.a11y} style={s.logBtn}>
                <GlassFill radius={radius.md} />
                <Ionicons name={b.icon} size={20} color={c.accentFg} />
                <Txt variant="subStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={s.chipLabel}>{b.label}</Txt>
              </PressableScale>
            ))}
          </View>

          {/* ── Suggested workout ─────────────────────────────────────────── */}
          <Panel>
            <View style={s.panelHead}>
              <SectionLabel>{suggestion.trainedToday ? 'Next up' : 'Suggested today'}</SectionLabel>
              <PressableScale
                onPress={() => setPickerOpen(true)}
                haptic="select"
                hitSlop={space.md}
                accessibilityLabel="Change workout"
                style={s.textBtn}
              >
                <Txt variant="subStrong" tone="accent">Change</Txt>
              </PressableScale>
            </View>
            <Txt variant="title">{kit.name}</Txt>
            <Txt variant="numSm" tone="muted" style={{ marginTop: 2 }}>
              {kit.exercises.length} exercises · {kit.duration.replace('~', '')} ·{' '}
              {suggestion.lastDoneDays === null ? 'new for you'
                : suggestion.lastDoneDays === 0 ? 'done today'
                : `${suggestion.lastDoneDays}d ago`}
            </Txt>
            <View style={{ marginTop: space.md }}>
              {kit.exercises.slice(0, 3).map(ex => (
                <View key={ex.exId} style={s.exRow}>
                  <Txt variant="body" numberOfLines={1} style={{ flex: 1 }}>{ex.name}</Txt>
                  <Txt variant="numSm" tone="muted">{ex.sets} {ex.sets === 1 ? 'set' : 'sets'}</Txt>
                </View>
              ))}
              {kit.exercises.length > 3 && (
                <Txt variant="sub" tone="muted" style={{ paddingVertical: space.sm }}>
                  and {kit.exercises.length - 3} more
                </Txt>
              )}
            </View>
            <Button
              label={isActive ? 'Resume workout' : 'Start workout'}
              icon="play"
              haptic="medium"
              onPress={() => (isActive ? launcher.resume() : launcher.startKit(kit))}
              style={{ marginTop: space.sm }}
            />
          </Panel>

          {/* ── Daily goals (100 XP each, once a day) ─────────────────────── */}
          <View style={{ gap: space.sm }}>
            <SectionLabel>Daily goals · 100 XP each</SectionLabel>
            <View style={s.logRow}>
              {GOAL_LABELS.map((label, i) => (
                <PressableScale
                  key={label}
                  onPress={() => claimGoal(i)}
                  disabled={goalDone[i]}
                  accessibilityLabel={goalDone[i] ? `${label} goal claimed today` : `Mark ${label} goal done for 100 XP`}
                  style={[s.goalBtn, goalDone[i] && s.goalBtnDone]}
                >
                  {goalDone[i] && <GlassFill radius={radius.md} />}
                  <Ionicons name={goalDone[i] ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={goalDone[i] ? c.accentFg : c.textMuted} />
                  <Txt variant="subStrong" tone={goalDone[i] ? 'muted' : 'text'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={s.chipLabel}>{label}</Txt>
                </PressableScale>
              ))}
            </View>
          </View>

          {/* ── Fuel ──────────────────────────────────────────────────────── */}
          <PressableScale
            onPress={() => router.navigate('/food')}
            haptic="select"
            accessibilityLabel={todayKcal > 0 ? `Fuel: ${todayKcal} of ${targets.kcal} calories` : 'Fuel: nothing logged yet today'}
            accessibilityHint="Opens Food"
            style={s.panelBtn}
          >
            <GlassFill radius={radius.lg} />
            <View style={s.panelHead}>
              <SectionLabel>Fuel</SectionLabel>
              <Ionicons name="chevron-forward" size={16} color={c.textMuted} />
            </View>
            {todayKcal > 0 ? (
              <>
                <Txt variant="numXl">
                  {todayKcal.toLocaleString()}
                  <Txt variant="numSm" tone="muted">  / {targets.kcal.toLocaleString()} cal</Txt>
                </Txt>
                <View style={{ marginVertical: space.md }}><Meter value={todayKcal / targets.kcal} label="Calories toward target" /></View>
                <View style={{ flexDirection: 'row' }}>
                  {macros.map(m => (
                    <View key={m.label} style={{ flex: 1 }}>
                      <Txt variant="num">{m.value}<Txt variant="caption" tone="muted"> / {m.target} g</Txt></Txt>
                      <Txt variant="caption" tone="muted">{m.label}</Txt>
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <>
                <Txt variant="bodyStrong">Nothing logged yet today</Txt>
                <Txt variant="sub" tone="muted" style={{ marginTop: space.xs }}>
                  Your {targets.kcal.toLocaleString()} cal target and macros fill in as you log meals.
                </Txt>
              </>
            )}
          </PressableScale>

          <ScoreFactors
            latestRecovery={progress?.today.latestRecovery ?? null}
            proteinToday={progress?.today.protein ?? 0}
            proteinTarget={targets.protein}
          />

          {/* ── Body weight ───────────────────────────────────────────────── */}
          <Panel style={{ gap: space.md }}>
            <SectionLabel>Body weight</SectionLabel>
            <View style={{ flexDirection: 'row', gap: space.lg }}>
              {([
                { key: 'current', label: 'Current', value: currentWeight, set: setCurrentWeight },
                { key: 'goal', label: 'Goal', value: goalWeight, set: setGoalWeight },
              ] as const).map(f => (
                <View key={f.key} style={{ flex: 1 }}>
                  <Txt variant="caption" tone="muted">{f.label}</Txt>
                  <View style={s.weightField}>
                    <TextInput
                      style={s.weightInput}
                      value={f.value}
                      onChangeText={f.set}
                      onEndEditing={() => { void saveWeight(f.key); }}
                      keyboardType="decimal-pad"
                      inputAccessoryViewID={DONE_BAR_ID}
                      placeholder="Add"
                      placeholderTextColor={c.textMuted}
                      selectionColor={c.accentFg}
                      returnKeyType="done"
                      editable={!!uid}
                      accessibilityLabel={`${f.label} weight in ${weightLabel(unitSystem)}`}
                    />
                    <Txt variant="sub" tone="muted">{weightLabel(unitSystem)}</Txt>
                    {!uid && (
                      <Pressable
                        style={StyleSheet.absoluteFill}
                        onPress={() => requireAccount(uid, 'weight')}
                        accessibilityRole="button"
                        accessibilityLabel={`Add ${f.label.toLowerCase()} weight`}
                      />
                    )}
                  </View>
                </View>
              ))}
            </View>
            <SaveToast status={weightStatus} />
          </Panel>
        </ScrollView>
      </SafeAreaView>

      <LevelUpOverlay info={levelUp} onDismiss={dismissLevelUp} />
    </View>
  );
}

const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.bg },
  safe: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'flex-end', gap: space.sm,
    paddingHorizontal: layout.screenPad, paddingTop: space.sm, paddingBottom: space.md,
  },
  levelChip: {
    height: minHit, paddingLeft: space.md, paddingRight: space.lg, borderRadius: minHit / 2,
    backgroundColor: c.panelHi, flexDirection: 'row', alignItems: 'center', gap: space.sm,
  },
  avatar: {
    width: minHit, height: minHit, borderRadius: minHit / 2,
    backgroundColor: c.panelHi, alignItems: 'center', justifyContent: 'center',
  },
  content: { paddingHorizontal: layout.screenPad, paddingBottom: space.xxxl, gap: space.md },

  logRow: { flexDirection: 'row', gap: space.sm },
  logBtn: {
    flex: 1, height: 56, borderRadius: radius.md,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
    paddingHorizontal: space.sm,
  },
  // Lets a label shrink a little on narrow phones instead of ending in "…"
  chipLabel: { flexShrink: 1 },
  goalBtn: {
    flex: 1, minHeight: Math.max(minHit, 48), borderRadius: radius.md,
    borderWidth: 1, borderColor: c.border,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs + 2,
    paddingHorizontal: space.sm,
  },
  goalBtnDone: { borderColor: 'transparent' },

  panelBtn: { borderRadius: radius.lg, padding: space.lg },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  textBtn: { minHeight: 24, justifyContent: 'center' },
  exRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    minHeight: 44, borderTopWidth: 1, borderTopColor: c.line,
  },

  weightField: {
    flexDirection: 'row', alignItems: 'baseline', gap: space.xs,
    borderBottomWidth: 1, borderBottomColor: c.border, minHeight: 52,
  },
  weightInput: {
    flex: 1, minHeight: 52, padding: 0,
    fontFamily: font.monoMedium, fontSize: 28, color: c.text,
  },
}));
