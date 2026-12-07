/**
 * Redy Wrapped — your training year as swipeable story cards, ending in a
 * shareable summary card. Tap right / left to move, hold to pause.
 */

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Dimensions, PanResponder, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, FadeIn, FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withTiming, ZoomIn,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { LINKUP_NAME } from '@/constants/social';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { fetchWrapped, MIN_WORKOUTS_FOR_WRAPPED, wrappedSeason, type WrappedData } from '@/lib/wrapped';

const { width: SW } = Dimensions.get('window');
const SLIDE_MS = 6500;

type Kind =
  | 'intro' | 'showedUp' | 'volume' | 'favorite' | 'progress' | 'prs'
  | 'rhythm' | 'linkup' | 'level' | 'awards' | 'summary';

const BG: Record<Kind, readonly [string, string]> = {
  intro:    ['#1b3d82', '#05070f'],
  showedUp: ['#2f6fd6', '#0a1640'],
  volume:   ['#ff8a00', '#3a1200'],
  favorite: ['#e0334a', '#2a0614'],
  progress: ['#18b67a', '#04261c'],
  prs:      ['#d9a400', '#2a1c00'],
  rhythm:   ['#8b6cf6', '#160b3a'],
  linkup:   ['#ff4f8b', '#2c0838'],
  level:    ['#f5b800', '#3a1a00'],
  awards:   ['#14b8d4', '#04252e'],
  summary:  ['#ff4f8b', '#1b3d82'],
};

const fmt = (n: number) => n.toLocaleString();
const fmtBig = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`
  : n >= 10_000 ? `${Math.round(n / 1000)}k` : fmt(n);

function buildSlides(d: WrappedData): Kind[] {
  const s: Kind[] = ['intro', 'showedUp', 'volume'];
  if (d.favorite)     s.push('favorite');
  if (d.mostProgress) s.push('progress');
  if (d.prCount > 0 || d.topLifts.length) s.push('prs');
  s.push('rhythm');
  if (d.linkUps > 0)  s.push('linkup');
  s.push('level');
  if (d.awards.some(a => a.earned)) s.push('awards');
  s.push('summary');
  return s;
}

// ─── Screen ────────────────────────────────────────────────────────────────────

export default function WrappedScreen() {
  const { userId } = useAuth();
  const { year: yearParam } = useLocalSearchParams<{ year?: string }>();
  const year = Number(yearParam) || wrappedSeason().year;

  const [data,  setData]  = useState<WrappedData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!userId) return;
    fetchWrapped(userId, year).then(setData).catch(() => setError(true));
  }, [userId, year]);

  // Never strand anyone here: go back if we can, otherwise to the Progress tab
  const close = () => {
    Haptics.selectionAsync();
    if (router.canGoBack()) router.back();
    else router.replace('/progress');
  };

  if (!userId) {
    return (
      <Shell kind="intro" onClose={close} tapToClose>
        <Text style={t.kicker}>REDY WRAPPED</Text>
        <Text style={t.headline}>Your year in lifting.</Text>
        <Text style={t.body}>Create a free account and your workouts turn into a Wrapped at the end of the year.</Text>
        <Pressable style={t.cta} onPress={() => requireAccount(null, 'workout')}>
          <Text style={t.ctaText}>Create Free Account</Text>
        </Pressable>
      </Shell>
    );
  }
  if (error) {
    return (
      <Shell kind="intro" onClose={close} tapToClose>
        <Text style={t.headline}>Couldn’t load your year.</Text>
        <Text style={t.body}>Check your connection and try again.</Text>
      </Shell>
    );
  }
  if (!data) {
    return (
      <Shell kind="intro" onClose={close} tapToClose>
        <ActivityIndicator color="#fff" size="large" />
        <Animated.Text entering={FadeIn.delay(300)} style={[t.body, { marginTop: 20 }]}>Crunching your {year}…</Animated.Text>
      </Shell>
    );
  }
  if (data.workouts < MIN_WORKOUTS_FOR_WRAPPED) {
    return (
      <Shell kind="intro" onClose={close} tapToClose>
        <Text style={t.kicker}>REDY WRAPPED {year}</Text>
        <Text style={t.headline}>Your Wrapped is still warming up.</Text>
        <Text style={t.body}>
          Log {MIN_WORKOUTS_FOR_WRAPPED - data.workouts} more workout{MIN_WORKOUTS_FOR_WRAPPED - data.workouts === 1 ? '' : 's'} in {year} to unlock it.
        </Text>
      </Shell>
    );
  }
  return <Stories data={data} onClose={close} />;
}

// ─── Story player ──────────────────────────────────────────────────────────────

function Stories({ data, onClose }: { data: WrappedData; onClose: () => void }) {
  const slides = useMemo(() => buildSlides(data), [data]);
  const [i, setI] = useState(0);
  const kind = slides[i];
  const last = i === slides.length - 1;

  const progress = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const paused = useRef(false);

  const go = useCallback((dir: 1 | -1) => {
    setI(cur => {
      const nextI = Math.min(Math.max(cur + dir, 0), slides.length - 1);
      if (nextI !== cur) Haptics.selectionAsync();
      return nextI;
    });
  }, [slides.length]);

  const run = useCallback((fromFraction: number) => {
    clearTimeout(timer.current);
    if (last) { progress.value = 1; return; }
    const remaining = (1 - fromFraction) * SLIDE_MS;
    progress.value = withTiming(1, { duration: remaining, easing: Easing.linear });
    timer.current = setTimeout(() => go(1), remaining);
  }, [last, go, progress]);

  useEffect(() => {
    progress.value = 0;
    run(0);
    if (i > 0) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    return () => clearTimeout(timer.current);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tap right / left to move; hold to pause
  const pause = () => {
    paused.current = true;
    clearTimeout(timer.current);
    cancelAnimation(progress);
  };
  const resume = () => {
    if (!paused.current) return;
    paused.current = false;
    run(progress.value);
  };
  const tap = (x: number) => {
    if (x < SW * 0.3) go(-1); else if (!last) go(1);
  };

  return (
    <Pressable
      style={{ flex: 1 }}
      delayLongPress={220}
      onLongPress={pause}
      onPressOut={resume}
      onPress={e => tap(e.nativeEvent.pageX ?? e.nativeEvent.locationX ?? SW)}
    >
      <Shell
        kind={kind}
        onClose={onClose}
        bars={<Bars count={slides.length} index={i} progress={progress} />}
        hint={!last}
      >
        <View key={i} style={{ width: '100%' }}>
          <SlideBody kind={kind} d={data} onDone={onClose} />
        </View>
      </Shell>
    </Pressable>
  );
}

function Bars({ count, index, progress }: { count: number; index: number; progress: SharedValue<number> }) {
  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  return (
    <View style={t.bars}>
      {Array.from({ length: count }, (_, k) => (
        <View key={k} style={t.bar}>
          {k < index && <View style={[t.barFill, { width: '100%' }]} />}
          {k === index && <Animated.View style={[t.barFill, fill]} />}
        </View>
      ))}
    </View>
  );
}

function Shell({
  kind, onClose, bars, hint, tapToClose, children,
}: {
  kind: Kind; onClose: () => void; bars?: React.ReactNode; hint?: boolean;
  /** Info screens: a tap anywhere closes Wrapped. */
  tapToClose?: boolean;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  // Swipe down anywhere to close (works on top of the tap-through stories)
  const swipe = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => g.dy > 18 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
    onPanResponderRelease: (_, g) => { if (g.dy > 80 || g.vy > 0.8) onClose(); },
  })).current;

  return (
    <View style={t.root} {...swipe.panHandlers}>
      <LinearGradient colors={BG[kind]} start={{ x: 0, y: 0 }} end={{ x: 0.4, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* Soft light from the top for depth */}
      <LinearGradient colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']} start={{ x: 0.2, y: 0 }} end={{ x: 0.5, y: 0.45 }}
        style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={[t.safe, { paddingTop: Math.max(insets.top, 54), paddingBottom: Math.max(insets.bottom, 20) }]}>
        {bars}
        <View style={t.topRow}>
          <Text style={t.brand}>REDY WRAPPED</Text>
          <Pressable onPress={onClose} hitSlop={16} style={t.close} accessibilityRole="button" accessibilityLabel="Close Wrapped">
            <Ionicons name="close" size={24} color="#fff" />
          </Pressable>
        </View>
        {tapToClose ? (
          <Pressable style={t.body_} onPress={onClose} accessibilityLabel="Close Wrapped">
            {children}
          </Pressable>
        ) : (
          <View style={t.body_}>{children}</View>
        )}
        <Text style={t.hint}>
          {tapToClose ? 'Tap anywhere to go back' : hint ? 'Tap to continue · hold to pause · swipe down to close' : 'Swipe down to close'}
        </Text>
      </View>
    </View>
  );
}

// ─── Slides ────────────────────────────────────────────────────────────────────

function Kicker({ children }: { children: string }) {
  return <Animated.Text entering={FadeInDown.duration(400)} style={t.kicker}>{children}</Animated.Text>;
}
function Big({ children, delay = 150 }: { children: React.ReactNode; delay?: number }) {
  return <Animated.Text entering={ZoomIn.delay(delay).springify().damping(14)} style={t.big} adjustsFontSizeToFit numberOfLines={1}>{children}</Animated.Text>;
}
function Head({ children, delay = 150 }: { children: React.ReactNode; delay?: number }) {
  return <Animated.Text entering={FadeInDown.delay(delay).duration(450)} style={t.headline}>{children}</Animated.Text>;
}
function Body({ children, delay = 500 }: { children: React.ReactNode; delay?: number }) {
  return <Animated.Text entering={FadeInUp.delay(delay).duration(450)} style={t.body}>{children}</Animated.Text>;
}

function SlideBody({ kind, d, onDone }: { kind: Kind; d: WrappedData; onDone: () => void }) {
  switch (kind) {
    case 'intro':
      return (
        <>
          <Animated.Text entering={ZoomIn.springify().damping(12)} style={t.emoji}>🚀</Animated.Text>
          <Head delay={250}>{d.year} was a big year.</Head>
          <Body delay={700}>Let’s look at what you lifted, where you got stronger, and who you trained with.</Body>
        </>
      );

    case 'showedUp':
      return (
        <>
          <Kicker>YOU SHOWED UP</Kicker>
          <Big>{fmt(d.workouts)}</Big>
          <Head delay={350}>workouts</Head>
          <Body delay={700}>
            {fmt(d.activeDays)} days in the gym · {d.hours >= 1 ? `${fmt(Math.round(d.hours))} hours` : 'every minute counted'} under the bar.
          </Body>
          <Stats delay={1000} items={[
            { v: fmt(d.totalSets), l: 'sets' },
            { v: fmtBig(d.totalReps), l: 'reps' },
            { v: `${Math.round((d.activeDays / 365) * 100)}%`, l: 'of days' },
          ]} />
        </>
      );

    case 'volume':
      return (
        <>
          <Kicker>TOTAL WEIGHT MOVED</Kicker>
          <Big>{fmtBig(d.totalVolume)}</Big>
          <Head delay={350}>pounds</Head>
          <Body delay={800}>{d.volumeCompare}</Body>
        </>
      );

    case 'favorite':
      return (
        <>
          <Kicker>YOUR GO-TO LIFT</Kicker>
          <Head delay={200}>{d.favorite!.name}</Head>
          <Stats delay={600} items={[
            { v: fmt(d.favorite!.sessions), l: 'sessions' },
            { v: fmt(d.favorite!.sets), l: 'sets' },
            ...(d.favorite!.bestWeight ? [{ v: `${d.favorite!.bestWeight}×${d.favorite!.bestReps}`, l: 'best set' }] : []),
          ]} />
          {d.topMuscle && (
            <Animated.View entering={FadeInUp.delay(1000)} style={t.pill}>
              <Text style={t.pillText}>#1 muscle group: {d.topMuscle.name} · {d.topMuscle.pct}% of your sets</Text>
            </Animated.View>
          )}
        </>
      );

    case 'progress': {
      const p = d.mostProgress!;
      return (
        <>
          <Kicker>MOST PROGRESS</Kicker>
          <Head delay={200}>{p.name}</Head>
          <Animated.View entering={FadeInUp.delay(500)} style={t.progressRow}>
            <View>
              <Text style={t.progressFrom}>{fmt(p.from)}</Text>
              <Text style={t.progressLabel}>first session</Text>
            </View>
            <Ionicons name="arrow-forward" size={28} color="rgba(255,255,255,0.7)" />
            <View>
              <Text style={t.progressTo}>{fmt(p.to)}</Text>
              <Text style={t.progressLabel}>lbs best</Text>
            </View>
          </Animated.View>
          <Big delay={900}>+{p.gainPct}%</Big>
          <Body delay={1200}>+{fmt(p.gain)} lbs stronger than where you started.</Body>
        </>
      );
    }

    case 'prs':
      return (
        <>
          <Kicker>PERSONAL RECORDS</Kicker>
          <Big>{fmt(d.prCount)}</Big>
          <Head delay={350}>{d.prCount === 1 ? 'PR this year' : 'PRs this year'}</Head>
          {d.topLifts.length > 0 && (
            <Animated.View entering={FadeInUp.delay(800)} style={t.list}>
              <Text style={t.listTitle}>Heaviest lifts</Text>
              {d.topLifts.map((l, k) => (
                <View key={l.name} style={t.listRow}>
                  <Text style={t.listRank}>{k + 1}</Text>
                  <Text style={t.listName} numberOfLines={1}>{l.name}</Text>
                  <Text style={t.listVal}>{fmt(l.weight)} × {l.reps}</Text>
                </View>
              ))}
            </Animated.View>
          )}
        </>
      );

    case 'rhythm':
      return (
        <>
          <Kicker>YOUR RHYTHM</Kicker>
          {d.timeOfDay && <Animated.Text entering={ZoomIn.springify()} style={t.emoji}>{d.timeOfDay.emoji}</Animated.Text>}
          <Head delay={250}>{d.favDay ? `${d.favDay} ${d.timeOfDay?.label ?? 'Lifter'}` : 'Steady'}</Head>
          <Stats delay={700} items={[
            { v: `${d.weekStreak}`, l: d.weekStreak === 1 ? 'week streak' : 'weeks in a row' },
            ...(d.bestMonth ? [{ v: d.bestMonth.name.slice(0, 3), l: `best month · ${d.bestMonth.workouts}` }] : []),
          ]} />
        </>
      );

    case 'linkup':
      return (
        <>
          <Kicker>{`BETTER TOGETHER`}</Kicker>
          <Big>{fmt(d.linkUps)}</Big>
          <Head delay={350}>{LINKUP_NAME}{d.linkUps === 1 ? '' : 's'}</Head>
          {d.topPartner && (
            <Body delay={800}>
              Your #1 training partner: {d.topPartner.name}, {d.topPartner.sessions} session{d.topPartner.sessions === 1 ? '' : 's'} together.
            </Body>
          )}
        </>
      );

    case 'level':
      return (
        <>
          <Kicker>XP EARNED</Kicker>
          <Big>+{fmtBig(d.xpEarned)}</Big>
          <Head delay={400}>Level {d.level} · {d.rank.icon} {d.rank.title}</Head>
        </>
      );

    case 'awards': {
      const earned = d.awards.filter(a => a.earned);
      return (
        <>
          <Kicker>{`AWARDS UNLOCKED · ${earned.length}/${d.awards.length}`}</Kicker>
          <View style={t.awardGrid}>
            {earned.slice(0, 9).map((a, k) => (
              <Animated.View key={a.id} entering={ZoomIn.delay(150 + k * 110).springify().damping(13)} style={t.award}>
                <Text style={t.awardIcon}>{a.icon}</Text>
                <Text style={t.awardTitle} numberOfLines={2}>{a.title}</Text>
                <Text style={t.awardDesc} numberOfLines={2}>{a.desc}</Text>
              </Animated.View>
            ))}
          </View>
        </>
      );
    }

    case 'summary':
      return <SummaryCard d={d} onDone={onDone} />;
  }
}

function Stats({ items, delay }: { items: { v: string; l: string }[]; delay: number }) {
  return (
    <Animated.View entering={FadeInUp.delay(delay)} style={t.stats}>
      {items.map(s => (
        <View key={s.l} style={t.stat}>
          <Text style={t.statV} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{s.v}</Text>
          <Text style={t.statL}>{s.l}</Text>
        </View>
      ))}
    </Animated.View>
  );
}

// ─── Shareable summary ─────────────────────────────────────────────────────────

function SummaryCard({ d, onDone }: { d: WrappedData; onDone: () => void }) {
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const [sharing, setSharing] = useState(false);

  const share = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSharing(true);
    try {
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `My ${d.year} on Redy` });
      } else {
        throw new Error('sharing unavailable');
      }
    } catch {
      // Fallback: share as text
      await Share.share({
        message: `My ${d.year} on Redy: ${d.workouts} workouts, ${fmtBig(d.totalVolume)} lbs moved, ${d.prCount} PRs. ${d.archetype.emoji} ${d.archetype.title}`,
      });
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      <Animated.View entering={ZoomIn.springify().damping(15)}>
      <View ref={cardRef} collapsable={false} style={t.shareCard}>
        <LinearGradient colors={['#151b33', '#0a0f1e']} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={['rgba(255,79,139,0.35)', 'rgba(74,144,226,0.0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Text style={t.scBrand}>REDY WRAPPED {d.year}</Text>
        <Text style={t.scEmoji}>{d.archetype.emoji}</Text>
        <Text style={t.scTitle}>{d.archetype.title}</Text>
        <Text style={t.scBlurb}>{d.archetype.blurb}</Text>
        <View style={t.scGrid}>
          <ScStat v={fmt(d.workouts)} l="workouts" />
          <ScStat v={fmtBig(d.totalVolume)} l="lbs moved" />
          <ScStat v={fmt(d.prCount)} l="PRs" />
          <ScStat v={`${d.weekStreak}`} l="week streak" />
        </View>
        {d.favorite && <ScRow label="Go-to lift" value={d.favorite.name} />}
        {d.mostProgress && <ScRow label="Most progress" value={`${d.mostProgress.name} +${d.mostProgress.gainPct}%`} />}
        {d.topPartner && <ScRow label={`Top ${LINKUP_NAME} partner`} value={d.topPartner.name} />}
        <ScRow label="Level" value={`${d.level} · ${d.rank.title}`} />
      </View>
      </Animated.View>

      <Animated.View entering={FadeInUp.delay(400)} style={t.shareRow}>
        <Pressable style={t.cta} onPress={share} disabled={sharing}>
          {sharing ? <ActivityIndicator color="#0a0f1e" /> : (
            <><Ionicons name="share-outline" size={18} color="#0a0f1e" /><Text style={t.ctaText}>Share my year</Text></>
          )}
        </Pressable>
        <Pressable style={t.doneBtn} onPress={onDone} hitSlop={8}>
          <Text style={t.doneText}>Done</Text>
        </Pressable>
      </Animated.View>
    </>
  );
}

function ScStat({ v, l }: { v: string; l: string }) {
  return (
    <View style={t.scStat}>
      <Text style={t.scStatV}>{v}</Text>
      <Text style={t.scStatL}>{l}</Text>
    </View>
  );
}
function ScRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={t.scRow}>
      <Text style={t.scRowL}>{label}</Text>
      <Text style={t.scRowV} numberOfLines={1}>{value}</Text>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const t = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#05070f' },
  safe: { flex: 1, paddingHorizontal: 24 },
  bars: { flexDirection: 'row', gap: 4, paddingTop: 8 },
  bar:  { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  barFill: { height: 3, backgroundColor: '#fff' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  brand: { fontSize: 12, fontWeight: '900', letterSpacing: 2.4, color: 'rgba(255,255,255,0.85)' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.30)' },
  body_: { flex: 1, justifyContent: 'center', paddingBottom: 40 },
  hint: { textAlign: 'center', fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.45)', paddingBottom: 8 },

  kicker:   { fontSize: 13, fontWeight: '900', letterSpacing: 2.2, color: 'rgba(255,255,255,0.80)', marginBottom: 10 },
  big:      { fontSize: 104, fontWeight: '900', color: '#fff', letterSpacing: -4, lineHeight: 112, fontVariant: ['tabular-nums'] },
  headline: { fontSize: 38, fontWeight: '900', color: '#fff', letterSpacing: -1, lineHeight: 42 },
  body:     { fontSize: 19, fontWeight: '600', color: 'rgba(255,255,255,0.85)', lineHeight: 27, marginTop: 14 },
  emoji:    { fontSize: 64, marginBottom: 14 },

  stats: { flexDirection: 'row', gap: 12, marginTop: 28 },
  stat:  { flex: 1, padding: 14, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.22)' },
  statV: { fontSize: 26, fontWeight: '900', color: '#fff', fontVariant: ['tabular-nums'] },
  statL: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.70)', marginTop: 2 },

  pill: { alignSelf: 'flex-start', marginTop: 24, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.25)' },
  pillText: { fontSize: 15, fontWeight: '700', color: '#fff' },

  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 22, marginBottom: 8 },
  progressFrom: { fontSize: 40, fontWeight: '900', color: 'rgba(255,255,255,0.65)', fontVariant: ['tabular-nums'] },
  progressTo:   { fontSize: 40, fontWeight: '900', color: '#fff', fontVariant: ['tabular-nums'] },
  progressLabel:{ fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.70)' },

  list: { marginTop: 26, padding: 16, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.25)' },
  listTitle: { fontSize: 12, fontWeight: '900', letterSpacing: 1.6, color: 'rgba(255,255,255,0.75)', marginBottom: 6 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  listRank: { width: 18, fontSize: 16, fontWeight: '900', color: 'rgba(255,255,255,0.6)' },
  listName: { flex: 1, fontSize: 16, fontWeight: '700', color: '#fff' },
  listVal:  { fontSize: 16, fontWeight: '900', color: '#fff', fontVariant: ['tabular-nums'] },

  awardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  award: {
    width: (SW - 48 - 20) / 3, padding: 12, borderRadius: 16, minHeight: 118,
    backgroundColor: 'rgba(0,0,0,0.25)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  awardIcon:  { fontSize: 28 },
  awardTitle: { fontSize: 12.5, fontWeight: '900', color: '#fff', marginTop: 8 },
  awardDesc:  { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.70)', marginTop: 2 },

  shareCard: { borderRadius: 26, overflow: 'hidden', padding: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  scBrand: { fontSize: 11, fontWeight: '900', letterSpacing: 2.4, color: '#ff8ab5' },
  scEmoji: { fontSize: 44, marginTop: 14 },
  scTitle: { fontSize: 30, fontWeight: '900', color: '#fff', letterSpacing: -0.6, marginTop: 6 },
  scBlurb: { fontSize: 15, fontWeight: '600', color: 'rgba(255,255,255,0.72)', marginTop: 4 },
  scGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 18, marginBottom: 8, rowGap: 14 },
  scStat: { width: '50%' },
  scStatV: { fontSize: 28, fontWeight: '900', color: '#fff', fontVariant: ['tabular-nums'] },
  scStatL: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.6)' },
  scRow: {
    flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.15)',
  },
  scRowL: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.6)' },
  scRowV: { flexShrink: 1, fontSize: 14, fontWeight: '800', color: '#fff' },

  shareRow: { marginTop: 18 },
  doneBtn:  { alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 32, marginTop: 4 },
  doneText: { fontSize: 16, fontWeight: '800', color: 'rgba(255,255,255,0.9)' },
  cta: {
    height: 54, borderRadius: 27, backgroundColor: '#fff',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 24,
  },
  ctaText: { fontSize: 16, fontWeight: '900', color: '#0a0f1e' },
});
