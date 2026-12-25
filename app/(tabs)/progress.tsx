/**
 * Progress: the body, your level and your streaks on one full screen. Scroll for
 * Redy Wrapped, body weight, your averages and badges.
 * Data comes from the shared progress store (lib/progressData.ts).
 */

import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { useLogSheets } from '@/components/log/LogSheets';
import { BadgeSheet, BadgesSection } from '@/components/progress/Achievements';
import { BadgeCelebration } from '@/components/progress/BadgeCelebration';
import { BodyPage, LevelPage } from '@/components/progress/LevelPage';
import { TrendsSection } from '@/components/progress/Trends';
import { WrappedEntry } from '@/components/progress/WrappedEntry';
import { Button, Txt } from '@/components/ui';
import { BigName } from '@/components/ui/figures';
import { ErrorState, LoadingState, Screen } from '@/components/ui/Screen';
import { requireAccount } from '@/lib/accountGate';
import { computeBadges, EMPTY_STATS, type BadgeState } from '@/lib/achievements';
import { useAuth } from '@/lib/authContext';
import { muscleBalance, pillarAverages, refreshProgress, useProgress, weightSeries, type Range } from '@/lib/progressData';
import { lbsToKg, weightLabel, type UnitSystem } from '@/lib/unitSystem';
import { wrappedSeason } from '@/lib/wrapped';
import { layout, makeStyles, space, useTheme } from '@/theme';

const DEFAULT_KCAL = 2500;
/** Empty space above the title of the badges. */
const BADGES_TITLE = 20;

export default function ProgressScreen() {
  const { c } = useTheme();
  const s = useStyles();
  const { userId } = useAuth();
  const { status, data } = useProgress();
  const { openWeight } = useLogSheets();

  const [viewport, setViewport] = useState(0);
  const [range, setRange] = useState<Range>('Month');
  const [allBadges, setAllBadges] = useState(false);
  const [sheetBadge, setSheetBadge] = useState<BadgeState | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [celebration, setCelebration] = useState<BadgeState | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const badgesTop = useRef(0);
  const toBadges = useRef(false);

  // Reload history every time the tab comes into view.
  useFocusEffect(useCallback(() => { void refreshProgress(userId); }, [userId]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refreshProgress(userId); } finally { setRefreshing(false); }
  }, [userId]);

  const weight = useMemo(() => {
    const units = (data?.profile?.unit_system ?? 'imperial') as UnitSystem;
    const inUnit = (lbs: number) => (units === 'metric' ? lbsToKg(lbs) : lbs);
    const series = data ? weightSeries(data, range).map(p => ({ ...p, value: inUnit(p.value) })) : [];
    const { goal_weight: goal, current_weight: now } = data?.profile ?? {};
    return {
      series,
      goal: goal ? inUnit(Number(goal)) : null,
      current: series.length ? series[series.length - 1].value : now ? inUnit(Number(now)) : null,
      unit: weightLabel(units),
    };
  }, [data, range]);

  const averages = useMemo(
    () => (data ? pillarAverages(data, range) : { recovery: null, calories: null, workouts: 0 }),
    [data, range],
  );
  const balance = useMemo(() => (data ? muscleBalance(data) : null), [data]);

  const stats = data?.stats ?? EMPTY_STATS;
  const badges = useMemo(() => computeBadges(stats, data?.unlockDates ?? {}), [stats, data?.unlockDates]);

  const openBadge = useCallback((b: BadgeState) => { setSheetBadge(b); setSheetOpen(true); }, []);
  const closeBadge = useCallback(() => setSheetOpen(false), []);
  const endCelebration = useCallback(() => setCelebration(null), []);
  const showAll = useCallback((open: boolean) => {
    toBadges.current = true;
    setAllBadges(open);
  }, []);
  // Once the list has grown or shrunk, it starts at the top of the screen
  const onGrown = useCallback(() => {
    if (!toBadges.current) return;
    toBadges.current = false;
    scroller.current?.scrollTo({ y: badgesTop.current + BADGES_TITLE, animated: true });
  }, []);

  const { inSeason } = wrappedSeason();

  let page: ReactNode;
  if (!userId) {
    page = (
      <BodyPage height={viewport}>
        <BigName size={64} line={0.86} end="add up">Watch it</BigName>
        <Txt tone="soft" style={s.guestText}>
          Create a free account to earn XP, keep streaks, unlock badges and see your trends.
        </Txt>
        <Button label="Create a free account" onPress={() => requireAccount(userId, 'profile')} />
      </BodyPage>
    );
  } else if (!data || !balance) {
    page = (
      <BodyPage height={viewport}>
        {status === 'error'
          ? <ErrorState title="Couldn’t load your progress" onRetry={() => { void refreshProgress(userId); }} />
          : <LoadingState label="Loading your progress" />}
      </BodyPage>
    );
  } else {
    page = (
      <>
        <LevelPage data={data} balance={balance} height={viewport} />
        <View style={s.details}>
          {inSeason && <WrappedEntry />}
          <TrendsSection
            range={range}
            onRange={setRange}
            weight={weight}
            averages={averages}
            kcalTarget={data.targets.kcal || DEFAULT_KCAL}
            onLogWeight={openWeight}
          />
        </View>
        <View style={s.details} onLayout={e => { badgesTop.current = e.nativeEvent.layout.y; }}>
          <BadgesSection badges={badges} stats={stats} open={allBadges} onOpenAll={showAll} onBadge={openBadge} />
          {!inSeason && <View style={{ marginTop: 22 }}><WrappedEntry /></View>}
          {__DEV__ && (
            <Button
              label="Preview badge unlock"
              icon="construct-outline"
              variant="outline"
              size="md"
              haptic="select"
              onPress={() => setCelebration(badges.find(b => b.unlocked) ?? badges[0])}
              style={s.devBtn}
            />
          )}
        </View>
      </>
    );
  }

  return (
    <Screen>
      <ScrollView
        ref={scroller}
        onLayout={e => setViewport(e.nativeEvent.layout.height)}
        onContentSizeChange={onGrown}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: space.xl }}
        refreshControl={userId
          ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.textMuted} colors={[c.text]} progressBackgroundColor={c.panel} />
          : undefined}
      >
        {page}
      </ScrollView>

      <BadgeSheet badge={sheetBadge} badges={badges} visible={sheetOpen} stats={stats} onClose={closeBadge} />
      {celebration && <BadgeCelebration badge={celebration} badges={badges} onDone={endCelebration} />}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  details: { paddingHorizontal: layout.screenPad, paddingTop: space.xs },
  guestText: { marginTop: 12, marginBottom: 18 },
  devBtn: { alignSelf: 'center', marginTop: space.xxl },
}));
