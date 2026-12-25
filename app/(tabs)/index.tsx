/**
 * Today: your level, stories, three numbers at a glance and your next workout on
 * one full screen. Scroll for food, what is behind your recovery score, body
 * weight and the daily goals.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, useWindowDimensions, View } from 'react-native';

import { useLogSheets } from '@/components/log/LogSheets';
import { useWorkoutLauncher } from '@/components/log/useWorkoutLauncher';
import { AccountSheet } from '@/components/today/AccountSheet';
import { LevelUpOverlay } from '@/components/today/LevelUpOverlay';
import { StoriesRow } from '@/components/today/StoriesRow';
import { BodyWeight, DailyGoals, FoodToday, sleepText, WhyRecovery } from '@/components/today/TodayDetails';
import { GlanceRow, TodayHeader, type Glance } from '@/components/today/TodayTop';
import { WorkoutPickerSheet } from '@/components/today/WorkoutPickerSheet';
import { relativeDate } from '@/components/train/format';
import { Button, Panel, Txt } from '@/components/ui';
import { statusColor } from '@/components/ui/figures';
import { Screen } from '@/components/ui/Screen';
import { CARD_FILL, CARD_PAD, CardActions, CardArt, CardBody, CardChip, CardWords, liftCount, planLine } from '@/components/WorkoutCard';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { refreshCircle } from '@/lib/circle';
import { claimDailyGoal, fetchWorkoutTemplates, type DailyGoal, type WorkoutLog, type WorkoutTemplateWithExercises } from '@/lib/database';
import { claimRecentLinkUpXP } from '@/lib/linkUp';
import { workoutLook } from '@/lib/muscles';
import { DEFAULT_TARGETS } from '@/lib/nutritionTargets';
import { buildPlans, type Plan } from '@/lib/plans';
import { dayKey, refreshProgress, useProgress } from '@/lib/progressData';
import { lbsToKg, weightLabel, type UnitSystem } from '@/lib/unitSystem';
import { useWorkout } from '@/lib/workoutContext';
import { levelFromXP } from '@/lib/xp';
import { haptic, layout, makeStyles, space, useTheme } from '@/theme';

const TRAINING_SETS_TARGET = 20; // sets per day that fill the training goal
/** `opens`: where a goal takes you while nothing is logged for it today. */
const GOALS = [
  { goal: 'recovery', label: 'Recovery', opens: 'Opens the check-in' },
  { goal: 'nutrition', label: 'Food', opens: 'Opens Food' },
  { goal: 'training', label: 'Training', opens: 'Opens Train' },
] as const satisfies readonly { goal: DailyGoal; label: string; opens: string }[];
const WEEK_MS = 7 * 86_400_000;
/** The card never gets shorter than this: on a small phone the page scrolls instead. */
const CARD_MIN_HEIGHT = 430;

/** Storage key for today's completed goals: one per user per local calendar day. */
function goalsKey(uid: string): string {
  const d = new Date();
  return `redy_goals_${uid}_${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** Workouts in the last seven days, the way Friends counts them. */
function doneThisWeek(workouts: readonly WorkoutLog[]): number {
  const from = Date.now() - WEEK_MS;
  return workouts.filter(w => w.logged_at && Date.parse(w.logged_at) > from).length;
}

// ─── The next workout ──────────────────────────────────────────────────────────

/** Fills what is left of the first screen. With no plan yet it holds the place, unlit. */
function NextWorkout({ plan, chip, week, onSwap }: { plan: Plan | null; chip: string; week: number; onSwap: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  const cardWidth = useWindowDimensions().width - layout.dockPad * 2;
  const [height, setHeight] = useState(0);
  const { userId } = useAuth();
  const { isActive, workoutName, exercises, startedAt } = useWorkout();
  const launcher = useWorkoutLauncher();

  const running = isActive ? { title: workoutName || 'Your workout', look: workoutLook(workoutName, exercises) } : null;
  const look = running?.look ?? plan?.look ?? null;
  const title = running?.title ?? plan?.name ?? '';
  const started = startedAt ? new Date(startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
  const start = () => {
    if (running) launcher.resume();
    else if (plan?.source.kind === 'mine') launcher.startTemplate(plan.source.template);
    else if (plan?.source.kind === 'kit') launcher.startKit(plan.source.kit);
  };

  return (
    <View style={s.card} onLayout={e => setHeight(e.nativeEvent.layout.height)}>
      <CardArt radius={30}>
        {look && height > 0 && <CardBody look={look} title={title} width={cardWidth} height={height} />}
      </CardArt>
      <View pointerEvents="none" style={s.cardTop}>
        {!!title && <CardChip>{running ? 'In progress' : chip}</CardChip>}
        {!running && week > 0 && <CardChip quiet>{`${week} this week`}</CardChip>}
      </View>
      {title ? (
        <View style={s.cardBody}>
          <CardWords
            title={title}
            line={running ? `${liftCount(exercises.length)} so far. Started at ${started}.` : planLine(plan!)}
            plan={running ? undefined : plan!}
            width={cardWidth - CARD_PAD * 2}
          />
          <CardActions
            left={{ icon: 'swap-horizontal-outline', label: 'Swap', onPress: onSwap, accessibilityLabel: 'Swap the workout' }}
            main={{ label: running ? 'Resume' : 'Start', onPress: start, accessibilityLabel: running ? `Resume ${title}` : `Start ${title}` }}
            onInvite={() => { if (requireAccount(userId, 'social')) { haptic('medium'); router.push('/partner'); } }}
          />
        </View>
      ) : <ActivityIndicator color={c.textMuted} style={{ marginBottom: 200 }} />}
    </View>
  );
}

// ─── Today ─────────────────────────────────────────────────────────────────────

export default function TodayScreen() {
  const { userId } = useAuth();
  const { c } = useTheme();
  const s = useStyles();
  const uid = userId ?? '';
  const { openCheckIn, openWeight } = useLogSheets();
  const { data: progress, status } = useProgress();

  const [viewport, setViewport] = useState(0);
  const [templates, setTemplates] = useState<WorkoutTemplateWithExercises[] | null>(null);
  /** XP just claimed, until the history on screen has been loaded again. */
  const [earned, setEarned] = useState({ uid, total: 0 });
  const [goalDone, setGoalDone] = useState([false, false, false]);
  /** The goal being claimed. One at a time, so the XP on screen adds up. */
  const [claiming, setClaiming] = useState<number | null>(null);
  const [claimFailed, setClaimFailed] = useState(false);
  const [levelUp, setLevelUp] = useState<{ level: number; totalXP: number } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  /** The workout picked in Swap, in place of the one that is up next. */
  const [pickedId, setPickedId] = useState<string | null>(null);

  // ── Load whenever the screen comes into view ───────────────────────────────
  useFocusEffect(useCallback(() => {
    if (!uid) { setTemplates([]); return; }
    let cancelled = false;
    void refreshProgress(uid);
    void refreshCircle(uid);
    fetchWorkoutTemplates(uid)
      .then(list => { if (!cancelled) setTemplates(list); })
      .catch(() => { if (!cancelled) setTemplates(list => list ?? []); });
    // Today's completed goals, so XP can't be claimed twice
    AsyncStorage.getItem(goalsKey(uid))
      .then(raw => { if (!cancelled) setGoalDone(raw ? JSON.parse(raw) : [false, false, false]); })
      .catch(() => {});
    // Link Up rewards that unlocked after you left (for example a partner hit a record later)
    void claimRecentLinkUpXP(uid).then(got => { if (got > 0) void refreshProgress(uid); });
    return () => { cancelled = true; };
  }, [uid]));

  // ── What the numbers say ───────────────────────────────────────────────────
  const targets = progress?.targets ?? DEFAULT_TARGETS;
  const today = progress?.today;
  const food = { kcal: today?.kcal ?? 0, protein: today?.protein ?? 0, carbs: today?.carbs ?? 0, fat: today?.fat ?? 0 };
  const sets = today?.sets ?? 0;
  const latest = today?.latestRecovery ?? null;
  const totalXP = Math.max(progress?.totalXP ?? 0, earned.uid === uid ? earned.total : 0);
  const level = levelFromXP(totalXP);

  const units = (progress?.profile?.unit_system ?? 'imperial') as UnitSystem;
  const unit = weightLabel(units);
  const inUnit = (lbs: number | null | undefined) => (lbs ? (units === 'metric' ? lbsToKg(Number(lbs)) : Number(lbs)) : null);
  const weight = inUnit(progress?.profile?.current_weight);
  const goalWeight = inUnit(progress?.profile?.goal_weight);

  const ready = !uid || (!!progress && templates !== null);
  const plans = useMemo(() => buildPlans(templates ?? [], progress?.workouts ?? []), [templates, progress?.workouts]);
  const picked = [...plans.mine, ...plans.kits].find(p => p.id === pickedId);
  const plan = picked ?? plans.next;
  const weekCount = useMemo(() => doneThisWeek(progress?.workouts ?? []), [progress?.workouts]);
  const firstDay = ready && !progress?.workouts.length && !progress?.foods.length && !progress?.recoveries.length;

  const left = targets.kcal - food.kcal;
  const glance: [Glance, Glance, Glance] = firstDay ? [
    {
      value: '0', unit: 'sets', lines: [{ text: 'Logged today' }],
      onPress: () => router.navigate('/train'), accessibilityLabel: 'No sets logged today', accessibilityHint: 'Opens Train',
    },
    {
      value: targets.kcal.toLocaleString(), lines: [{ text: 'Calories to eat' }],
      onPress: () => router.navigate('/food'), accessibilityLabel: `${targets.kcal} calories to eat today`, accessibilityHint: 'Opens Food',
    },
    {
      value: weight === null ? '–' : String(weight), unit: weight === null ? undefined : unit,
      lines: [{ text: goalWeight === null ? 'Your weight' : `Goal ${goalWeight}` }],
      onPress: openWeight, accessibilityLabel: weight === null ? 'Add your weight' : `${weight} ${unit}`, accessibilityHint: 'Opens the weight log',
    },
  ] : [
    {
      value: latest ? String(latest.score) : '–', unit: latest ? '/ 10' : undefined,
      color: latest ? statusColor(c, latest.score / 10) : undefined,
      lines: [
        { text: 'Recovery' },
        { text: !latest ? 'Check in'
          : dayKey(latest.logged_at ?? '') === dayKey(new Date()) ? `Slept ${sleepText(latest.sleep_hours)}`
          : relativeDate(latest.logged_at ?? '') },
      ],
      onPress: openCheckIn, accessibilityLabel: latest ? `Recovery ${latest.score} of 10` : 'Recovery, not checked in yet', accessibilityHint: 'Opens the check-in',
    },
    {
      value: progress ? food.kcal.toLocaleString() : '–',
      lines: [left < 0 ? { text: `${(-left).toLocaleString()} cal over`, color: c.danger } : { text: `${left.toLocaleString()} cal left` }],
      onPress: () => router.navigate('/food'), accessibilityLabel: `${food.kcal} of ${targets.kcal} calories`, accessibilityHint: 'Opens Food',
    },
    {
      value: progress ? String(sets) : '–', unit: `of ${TRAINING_SETS_TARGET}`, lines: [{ text: 'Sets today' }],
      onPress: () => router.navigate('/train'), accessibilityLabel: `${sets} of ${TRAINING_SETS_TARGET} sets today`, accessibilityHint: 'Opens Train',
    },
  ];

  // ── Daily goals ────────────────────────────────────────────────────────────
  const isToday = (row: { logged_at?: string }) => dayKey(row.logged_at ?? '') === dayKey(new Date());
  const goalLogged = [progress?.recoveries, progress?.foods, progress?.workouts].map(rows => !!rows?.some(isToday));
  const openGoalLog = [openCheckIn, () => router.navigate('/food'), () => router.navigate('/train')];

  const claimGoal = async (idx: number) => {
    if (!requireAccount(uid, 'goal')) return;
    setClaimFailed(false);
    if (progress && !goalLogged[idx]) { openGoalLog[idx](); return; }
    setClaiming(idx);
    try {
      const total = totalXP + await claimDailyGoal(GOALS[idx].goal);
      haptic('success');
      const next = goalDone.map((done, i) => done || i === idx);
      setGoalDone(next);
      AsyncStorage.setItem(goalsKey(uid), JSON.stringify(next)).catch(() => {});
      setEarned({ uid, total });
      const reached = levelFromXP(total).level;
      if (reached > level.level) setLevelUp({ level: reached, totalXP: total });
    } catch {
      haptic('warning');
      setClaimFailed(true);
    } finally {
      setClaiming(null);
    }
    void refreshProgress(uid);
  };

  const dismissLevelUp = useCallback(() => setLevelUp(null), []);

  return (
    <Screen>
      <ScrollView
        onLayout={e => setViewport(e.nativeEvent.layout.height)}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: space.xl }}
      >
        <View style={{ minHeight: viewport }}>
          <TodayHeader
            level={level.level}
            progress={level.progress}
            xpLeft={level.xpNeeded - level.xpIn}
            totalXP={totalXP}
            onAccount={() => { if (requireAccount(uid, 'profile')) setAccountOpen(true); }}
          />
          <StoriesRow uid={uid} name={progress?.profile?.username || 'You'} workouts={progress?.workouts ?? []} />
          <GlanceRow items={glance} />
          {status === 'error' && !progress ? (
            <Panel style={{ gap: space.md, marginHorizontal: layout.dockPad }}>
              <Txt variant="bodyStrong">Couldn&apos;t load your day</Txt>
              <Txt variant="sub" tone="muted">Check your connection, then try again.</Txt>
              <Button label="Try again" variant="secondary" size="md" icon="refresh" onPress={() => { void refreshProgress(uid); }} />
            </Panel>
          ) : (
            <NextWorkout
              plan={ready ? plan : null}
              chip={firstDay && !picked ? 'Start here' : 'Your next workout'}
              week={weekCount}
              onSwap={() => setPickerOpen(true)}
            />
          )}
        </View>

        <View style={s.details}>
          <FoodToday food={food} targets={targets} onPress={() => router.navigate('/food')} />
          <WhyRecovery latest={latest} protein={food.protein} proteinTarget={targets.protein} onCheckIn={openCheckIn} />
          <BodyWeight now={weight} goal={goalWeight} start={inUnit(progress?.weights[0]?.weight_lbs)} unit={unit} onPress={openWeight} />
          <DailyGoals
            goals={GOALS.map(({ goal, label, opens }, i) => ({
              label,
              done: goalDone[i],
              over: goal === 'nutrition' && left < 0,
              opens: progress && !goalLogged[i] ? opens : undefined,
              busy: claiming === i,
              onPress: () => { void claimGoal(i); },
            }))}
            waiting={claiming !== null}
            failed={claimFailed}
          />
        </View>
      </ScrollView>

      <WorkoutPickerSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        plans={plans}
        currentId={plan.id}
        onPick={id => { setPickedId(id); setPickerOpen(false); }}
      />
      <AccountSheet visible={accountOpen} onClose={() => setAccountOpen(false)} totalXP={totalXP} />
      <LevelUpOverlay info={levelUp} gender={progress?.profile?.gender} since={progress?.xp} onDismiss={dismissLevelUp} />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  card: {
    flex: 1, minHeight: CARD_MIN_HEIGHT, justifyContent: 'flex-end', borderRadius: 30, backgroundColor: CARD_FILL,
    marginHorizontal: layout.dockPad, marginBottom: layout.dockPad,
    boxShadow: '0px 24px 40px -18px rgba(0,0,0,0.9), 0px 0px 0px 1px rgba(255,255,255,0.07)',
  },
  cardTop: {
    position: 'absolute', top: 14, left: 14, right: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm,
  },
  cardBody: { paddingHorizontal: CARD_PAD, paddingBottom: CARD_PAD },
  details: { paddingHorizontal: layout.screenPad, paddingTop: space.xs },
}));
