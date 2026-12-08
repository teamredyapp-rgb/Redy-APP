/**
 * Progress: level (the orb), streaks, trends, achievements and Redy Wrapped.
 * Data comes from the shared progress store (lib/progressData.ts).
 */

import { useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLogSheets } from '@/components/log/LogSheets';
import { AchievementsSection, BadgeSheet } from '@/components/progress/Achievements';
import { BadgeCelebration } from '@/components/progress/BadgeCelebration';
import { TrendsSection } from '@/components/progress/Trends';
import { WrappedEntry } from '@/components/progress/WrappedEntry';
import { Button, Panel, SectionLabel, Txt } from '@/components/ui';
import { Ambient } from '@/components/ui/Ambient';
import { useTabBarSpace } from '@/components/ui/useTabBarSpace';
import { VoltOrb } from '@/components/VoltOrb';
import { requireAccount } from '@/lib/accountGate';
import { badgeCount, computeBadges, EMPTY_STATS, type BadgeState } from '@/lib/achievements';
import { useAuth } from '@/lib/authContext';
import { pillarAverages, refreshProgress, useProgress, weightSeries, type ProgressData, type Range } from '@/lib/progressData';
import { wrappedSeason } from '@/lib/wrapped';
import { levelFromXP, rankForLevel } from '@/lib/xp';
import { layout, makeStyles, space, useTheme } from '@/theme';

const ORB_MAX = 220;
const DEFAULT_KCAL = 2500;

const STREAKS = [
  { key: 'training', label: 'Training', start: 'Log a workout to start' },
  { key: 'nutrition', label: 'Food', start: 'Log a meal to start' },
  { key: 'recovery', label: 'Recovery', start: 'Check in to start' },
] as const;

// ─── Hero: orb + level ─────────────────────────────────────────────────────────

function LevelHero({ totalXP, active, size }: { totalXP: number; active: boolean; size: number }) {
  const s = useStyles();
  const { level, progress, xpIn, xpNeeded } = levelFromXP(totalXP);
  const { title } = rankForLevel(level); // the rank's emoji icon is deliberately not shown
  const maxed = level >= 100;
  const line = maxed
    ? `${totalXP.toLocaleString()} XP · top level`
    : `${xpIn.toLocaleString()} / ${xpNeeded.toLocaleString()} XP · ${(xpNeeded - xpIn).toLocaleString()} to level ${level + 1}`;
  return (
    <View style={s.hero}>
      <VoltOrb
        size={size}
        progress={maxed ? 1 : progress}
        active={active}
        accessibilityLabel={maxed
          ? `Level ${level}, the top level`
          : `Level ${level}, ${Math.round(progress * 100)} percent of the way to level ${level + 1}`}
      />
      <Txt variant="label" tone="accent" style={s.heroLevel}>Level {level}</Txt>
      <Txt variant="title">{title}</Txt>
      <Txt variant="numSm" tone="muted" style={s.heroXp}>{line}</Txt>
    </View>
  );
}

// ─── Streaks ───────────────────────────────────────────────────────────────────

function Streaks({ streaks }: { streaks: ProgressData['streaks'] }) {
  const s = useStyles();
  return (
    <Panel style={s.streakPanel}>
      {STREAKS.map(({ key, label, start }, i) => {
        const days = streaks[key];
        return (
          <View
            key={key}
            style={[s.streakCell, i > 0 && s.streakDivider]}
            accessible
            accessibilityLabel={days > 0 ? `${label}: ${days} day streak` : `${label}: no streak. ${start}`}
          >
            <Txt variant="sub" tone="muted">{label}</Txt>
            {days > 0 ? (
              <>
                <Txt variant="numLg">{days}</Txt>
                <Txt variant="caption" tone="muted">day streak</Txt>
              </>
            ) : (
              <Txt variant="caption" style={s.streakStart}>{start}</Txt>
            )}
          </View>
        );
      })}
    </Panel>
  );
}

// ─── Screen ────────────────────────────────────────────────────────────────────

export default function ProgressScreen() {
  const { c } = useTheme();
  const s = useStyles();
  const tabBarSpace = useTabBarSpace();
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const { userId } = useAuth();
  const { status, data } = useProgress();
  const { openWeight } = useLogSheets();

  const [range, setRange] = useState<Range>('Month');
  const [sheetBadge, setSheetBadge] = useState<BadgeState | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [celebration, setCelebration] = useState<BadgeState | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Reload history every time the tab comes into view.
  useFocusEffect(useCallback(() => { void refreshProgress(userId); }, [userId]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refreshProgress(userId); } finally { setRefreshing(false); }
  }, [userId]);

  const weight = useMemo(() => {
    const series = data ? weightSeries(data, range) : [];
    const goal = data?.profile?.goal_weight ? Number(data.profile.goal_weight) : null;
    const current = series.length
      ? series[series.length - 1].value
      : (data?.profile?.current_weight ? Number(data.profile.current_weight) : null);
    return { series, goal, current };
  }, [data, range]);

  const averages = useMemo(
    () => (data ? pillarAverages(data, range) : { recovery: null, calories: null, workouts: 0 }),
    [data, range],
  );

  const stats = data?.stats ?? EMPTY_STATS;
  const badges = useMemo(() => computeBadges(stats, data?.unlockDates ?? {}), [stats, data?.unlockDates]);
  const { unlocked, total } = useMemo(() => badgeCount(stats), [stats]);

  const openBadge = useCallback((b: BadgeState) => { setSheetBadge(b); setSheetOpen(true); }, []);
  const closeBadge = useCallback(() => setSheetOpen(false), []);
  const endCelebration = useCallback(() => setCelebration(null), []);

  const orbSize = Math.min(ORB_MAX, width - layout.screenPad * 2);
  const inSeason = wrappedSeason().inSeason;

  const header = <Txt variant="display" accessibilityRole="header" style={s.title}>Progress</Txt>;
  const refresh = userId
    ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.textMuted} colors={[c.text]} progressBackgroundColor={c.panel} />
    : undefined;

  let body: ReactNode;
  if (!userId) {
    body = (
      <>
        <View style={s.hero}>
          <VoltOrb size={orbSize} progress={0} active={focused} accessibilityLabel="Level gauge, empty" />
        </View>
        <View style={s.stateBlock}>
          <Txt variant="heading" style={s.centerText}>Your progress lives in your account</Txt>
          <Txt variant="body" tone="muted" style={s.centerText}>
            Create a free account to earn XP, keep streaks, unlock badges and see your trends.
          </Txt>
          <Button label="Create a free account" onPress={() => requireAccount(userId, 'profile')} style={s.stateBtn} />
        </View>
      </>
    );
  } else if (!data && status === 'error') {
    body = (
      <View style={s.stateBlock}>
        <Txt variant="heading" style={s.centerText}>Couldn’t load your progress</Txt>
        <Txt variant="body" tone="muted" style={s.centerText}>Check your connection, then try again.</Txt>
        <Button label="Try again" icon="refresh" onPress={() => { void refreshProgress(userId); }} style={s.stateBtn} />
      </View>
    );
  } else if (!data) {
    body = (
      <View style={s.loading} accessible accessibilityRole="progressbar" accessibilityLabel="Loading your progress">
        <ActivityIndicator color={c.textMuted} />
        <Txt variant="sub" tone="muted">Loading your progress</Txt>
      </View>
    );
  } else {
    body = (
      <>
        <LevelHero totalXP={data.totalXP} active={focused} size={orbSize} />

        <View style={s.section}>
          <SectionLabel style={s.sectionLabel}>Streaks</SectionLabel>
          <Streaks streaks={data.streaks} />
        </View>

        {inSeason && <View style={s.section}><WrappedEntry /></View>}

        <View style={s.section}>
          <TrendsSection
            range={range}
            onRange={setRange}
            weight={weight}
            averages={averages}
            kcalTarget={data.targets.kcal || DEFAULT_KCAL}
            onLogWeight={openWeight}
          />
        </View>

        <View style={s.section}>
          <AchievementsSection badges={badges} stats={stats} unlocked={unlocked} total={total} onOpen={openBadge} />
        </View>

        {!inSeason && <View style={s.section}><WrappedEntry /></View>}

        {__DEV__ && (
          <Button
            label="Preview badge unlock"
            icon="construct-outline"
            variant="outline"
            size="md"
            haptic="select"
            onPress={() => {
              const demo = badges.find(b => b.unlocked) ?? badges[0];
              if (demo) setCelebration(demo);
            }}
            style={s.devBtn}
          />
        )}
      </>
    );
  }

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      {/* The orb is already a field of dots, so this screen takes the light without them */}
      <Ambient dots={false} />
      <ScrollView
        contentContainerStyle={[s.content, { paddingBottom: space.xxxl + tabBarSpace }]}
        showsVerticalScrollIndicator={false}
        refreshControl={refresh}
      >
        {header}
        {body}
      </ScrollView>

      <BadgeSheet badge={sheetBadge} visible={sheetOpen} stats={stats} onClose={closeBadge} />
      {celebration && <BadgeCelebration badge={celebration} onDone={endCelebration} />}
    </SafeAreaView>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.bg },
  content: { paddingHorizontal: layout.screenPad, paddingBottom: space.xxxl, flexGrow: 1 },
  title: { paddingTop: space.sm, paddingBottom: space.xs },

  hero: { alignItems: 'center', marginTop: space.xs },
  heroLevel: { marginTop: space.sm },
  heroXp: { marginTop: 2, textAlign: 'center' },

  section: { marginTop: space.xxl },
  sectionLabel: { marginBottom: space.md },

  streakPanel: { flexDirection: 'row', padding: 0 },
  streakCell: { flex: 1, padding: space.lg, gap: 2 },
  streakDivider: { borderLeftWidth: 1, borderLeftColor: c.line },
  streakStart: { marginTop: space.xs },

  stateBlock: { alignItems: 'center', gap: space.sm, marginTop: space.xl, paddingHorizontal: space.sm },
  stateBtn: { alignSelf: 'stretch', marginTop: space.lg },
  centerText: { textAlign: 'center' },
  loading: { flex: 1, minHeight: 320, alignItems: 'center', justifyContent: 'center', gap: space.md },

  devBtn: { alignSelf: 'center', marginTop: space.xxl },
}));
