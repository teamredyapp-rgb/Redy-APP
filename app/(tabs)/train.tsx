/**
 * Train: your workouts and the starter kits as a stack of cards on one full
 * screen, with Link Up under it. Scroll for your workouts as a list, what you
 * did lately and the Rookie Path; the empty workout is always one tap away there.
 */

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, RefreshControl, Text, View } from 'react-native';
import Animated, {
  FadeIn, FadeOut, LinearTransition, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { BodyThumb } from '@/components/BodyArt';
import { LinkUpEntryCard } from '@/components/LinkUpEntryCard';
import { useWorkoutLauncher } from '@/components/log/useWorkoutLauncher';
import { DeckPills } from '@/components/train/DeckPills';
import { fmtDuration, liftsWithRecord, plural, relativeDate, shortVolume } from '@/components/train/format';
import { OpenCard, type WorkoutEdit } from '@/components/train/OpenCard';
import { PastWorkout } from '@/components/train/PastWorkout';
import { RookiePathCard, RookiePathSheet } from '@/components/train/RookiePath';
import { StartBar } from '@/components/train/StartBar';
import { WorkoutDeck, type DeckRef } from '@/components/train/WorkoutDeck';
import { Button, Txt } from '@/components/ui';
import { Bar, Big, Num, RoundPlay, Row, SectionTitle } from '@/components/ui/figures';
import { Icon } from '@/components/ui/Icon';
import { ErrorState, LoadingState, Screen } from '@/components/ui/Screen';
import { useUndoToast } from '@/components/ui/UndoToast';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import {
  deleteWorkoutLog,
  deleteWorkoutTemplate,
  fetchRecentWorkoutLogs,
  fetchWorkoutTemplates,
  saveWorkoutTemplate,
  updateWorkoutTemplate,
  type WorkoutLog,
  type WorkoutTemplateWithExercises,
} from '@/lib/database';
import { previewDeck } from '@/lib/devShortcuts';
import { buildPlans, type Plan } from '@/lib/plans';
import { refreshProgress, useProgress } from '@/lib/progressData';
import { font, haptic, layout, makeStyles, space, spring, useTheme } from '@/theme';

const RECENT_COUNT = 3;
/** Time for a page or sheet to slide away before another screen is pushed over it. */
const SHEET_CLOSE_MS = 360;
/** The stack never gets shorter than this: on a small phone the page scrolls instead. */
const DECK_MIN_HEIGHT = 380;
/** Scrolled this far, the button for an empty workout comes up. */
const BAR_FROM = 90;

// Browser reloads can kill the Undo timer without unmounting React. Remember
// only the current deletion, for this tab and account, until Undo or commit.
function pendingSession(uid: string) {
  const key = `redy_pending_session_delete_${uid}`;
  return {
    read() {
      if (Platform.OS !== 'web') return null;
      try { return sessionStorage.getItem(key); } catch { return null; }
    },
    remember(id: string) {
      if (Platform.OS !== 'web') return;
      try { sessionStorage.setItem(key, id); } catch { /* storage unavailable */ }
    },
    clear(id: string) {
      if (this.read() !== id) return;
      try { sessionStorage.removeItem(key); } catch { /* storage unavailable */ }
    },
  };
}

const newestFirst = (a: WorkoutLog, b: WorkoutLog) => (b.logged_at ?? '').localeCompare(a.logged_at ?? '');

// ─── Screen ────────────────────────────────────────────────────────────────────

export default function TrainScreen() {
  const { c } = useTheme();
  const s = useStyles();
  const { userId } = useAuth();
  const uid = userId ?? '';
  const showUndo = useUndoToast();
  const { data: progress, status: progressStatus } = useProgress();
  const [viewport, setViewport] = useState(0);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [templates, setTemplates] = useState<WorkoutTemplateWithExercises[]>([]);
  const [recent, setRecent] = useState<WorkoutLog[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  /** The card in front, or null for the first. */
  const [activeId, setActiveId] = useState<string | null>(null);
  const deck = useRef<DeckRef>(null);
  /** The opened card. Kept while the page slides away, and after its workout is deleted. */
  const [opened, setOpened] = useState<Plan | null>(null);
  const [openedVisible, setOpenedVisible] = useState(false);
  const [editing, setEditing] = useState(false);
  const [session, setSession] = useState<WorkoutLog | null>(null);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [rookieOpen, setRookieOpen] = useState(false);

  const closeOpened = useCallback(() => setOpenedVisible(false), []);
  const launcher = useWorkoutLauncher(closeOpened);

  // Sessions deleted but still undoable: hidden here even if a refresh brings them back.
  const pendingDeletes = useRef(new Set<string>());
  // Saved workouts deleted but still undoable, hidden the same way.
  const pendingTemplateDeletes = useRef(new Set<string>());
  const pending = useMemo(() => pendingSession(uid), [uid]);

  // A different account (or signing out) starts from a clean slate.
  const [dataUid, setDataUid] = useState(uid);
  if (dataUid !== uid) {
    setDataUid(uid);
    setStatus('loading');
    setTemplates([]);
    setRecent([]);
  }

  const load = useCallback(async (isLive: () => boolean = () => true) => {
    if (!uid) return;
    // A normal tab switch retains the live Undo toast. Only a reload loses it.
    const interrupted = pending.read();
    if (interrupted && !pendingDeletes.current.has(interrupted)) {
      pendingDeletes.current.add(interrupted);
      try {
        await deleteWorkoutLog(interrupted);
        void refreshProgress(uid);
      } catch {
        if (isLive()) setDeleteError("Couldn't finish deleting your session. Please try again.");
      } finally {
        pendingDeletes.current.delete(interrupted);
        pending.clear(interrupted);
      }
    }
    try {
      const [tpls, logs] = await Promise.all([
        fetchWorkoutTemplates(uid),
        fetchRecentWorkoutLogs(uid, RECENT_COUNT + pendingDeletes.current.size),
      ]);
      if (!isLive()) return;
      setTemplates(tpls.filter(t => !pendingTemplateDeletes.current.has(t.id)));
      setRecent(logs.filter(l => !l.id || !pendingDeletes.current.has(l.id)).slice(0, RECENT_COUNT));
      setStatus('ready');
    } catch {
      // A refresh that fails keeps what is on screen; only a failed first load shows the error.
      if (isLive()) setStatus(st => (st === 'ready' ? st : 'error'));
    }
  }, [uid, pending]);

  // Reload whenever the tab comes into view (for example right after finishing a workout).
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    void refreshProgress(uid);
    let live = true;
    void load(() => live);
    return () => { live = false; };
  }, [uid, load]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await Promise.all([load(), refreshProgress(uid)]); } finally { setRefreshing(false); }
  }, [load, uid]);

  const retry = useCallback(() => { setStatus('loading'); void load(); }, [load]);

  // The delete error clears itself after a few seconds.
  useEffect(() => {
    if (!deleteError) return;
    const t = setTimeout(() => setDeleteError(''), 6000);
    return () => clearTimeout(t);
  }, [deleteError]);

  // ── The stack: up next first, then the rest of yours, then the starter kits ─
  const ready = !uid || (status !== 'loading' && (!!progress || progressStatus === 'error'));
  const plans = useMemo(() => buildPlans(templates, progress?.workouts ?? []), [templates, progress?.workouts]);
  const cards = useMemo(
    () => previewDeck([...plans.mine.filter(p => p.id === plans.next.id), ...plans.mine.filter(p => p.id !== plans.next.id), ...plans.kits]),
    [plans],
  );
  const front = Math.max(0, cards.findIndex(p => p.id === activeId));

  // ── Actions ────────────────────────────────────────────────────────────────
  const { startKit, startTemplate } = launcher;
  const start = useCallback((plan: Plan) => {
    if (plan.source.kind === 'mine') startTemplate(plan.source.template);
    else startKit(plan.source.kit);
  }, [startKit, startTemplate]);
  const openPlan = useCallback((plan: Plan) => { haptic('select'); setOpened(plan); setEditing(false); setOpenedVisible(true); }, []);
  const editPlan = useCallback((plan: Plan) => {
    if (!requireAccount(uid, 'workout')) return;
    haptic('light');
    setOpened(plan);
    setEditing(true);
    setOpenedVisible(true);
  }, [uid]);
  const invite = useCallback(() => {
    if (!requireAccount(uid, 'social')) return;
    haptic('medium');
    router.push('/partner');
  }, [uid]);
  /** The same from the opened card: the page has to be gone before another screen comes over it. */
  const afterPage = useCallback((next: () => void) => { setOpenedVisible(false); setTimeout(next, SHEET_CLOSE_MS); }, []);
  const openSession = useCallback((log: WorkoutLog) => { setSession(log); setSessionOpen(true); }, []);

  const saveEdit = useCallback(async (plan: Plan, edit: WorkoutEdit) => {
    if (plan.source.kind === 'mine') {
      const before = plan.source.template.exercises;
      await updateWorkoutTemplate(plan.id, edit.name, edit.lifts.map((lift, i) => (
        // What the workout already knows about a lift stays with it
        before[plan.lifts.findIndex(l => l.key === lift.key)] ?? { exercise_id: lift.exId, name: lift.name, muscle: lift.muscle, sort_order: i }
      )));
      await load();
    } else {
      const saved = await saveWorkoutTemplate(uid, edit.name, edit.lifts.map((lift, i) => ({
        exerciseId: lift.exId, name: lift.name, muscle: lift.muscle, sortOrder: i,
        prevWeight: parseFloat(lift.last?.weight ?? '') || 0, prevReps: parseInt(lift.last?.reps ?? '', 10) || 0,
      })));
      await load();
      setOpened({ ...plan, id: saved.id });
      deck.current?.show(saved.id);
    }
    setEditing(false);
  }, [load, uid]);

  const deleteSession = useCallback((log: WorkoutLog) => {
    const id = log.id;
    if (!id) return;
    setSessionOpen(false);
    setDeleteError('');
    pendingDeletes.current.add(id);
    pending.remember(id);
    setRecent(list => list.filter(l => l.id !== id));

    const putBack = () => {
      pending.clear(id);
      pendingDeletes.current.delete(id);
      setRecent(list => (list.some(l => l.id === id) ? list : [...list, log].sort(newestFirst).slice(0, RECENT_COUNT)));
    };

    // The toast lives at the app root, under the sheet's modal: show it once the sheet has gone.
    setTimeout(() => showUndo({
      message: `${log.workout_name} deleted`,
      onUndo: putBack,
      onCommit: async () => {
        try {
          await deleteWorkoutLog(id);
          pending.clear(id);
          pendingDeletes.current.delete(id);
          void refreshProgress(uid);
          void load(); // the next older session moves up into the list
        } catch {
          putBack();
          haptic('warning');
          setDeleteError(`Couldn't delete ${log.workout_name}. It's back in your list.`);
        }
      },
    }), SHEET_CLOSE_MS);
  }, [showUndo, uid, load, pending]);

  const deleteTemplate = useCallback((tpl: WorkoutTemplateWithExercises) => {
    const id = tpl.id;
    setOpenedVisible(false);
    setDeleteError('');
    pendingTemplateDeletes.current.add(id);
    let index = -1;
    setTemplates(list => {
      index = list.findIndex(t => t.id === id);
      return list.filter(t => t.id !== id);
    });

    const putBack = () => {
      pendingTemplateDeletes.current.delete(id);
      setTemplates(list => {
        if (list.some(t => t.id === id)) return list;
        const at = index < 0 ? list.length : Math.min(index, list.length);
        return [...list.slice(0, at), tpl, ...list.slice(at)];
      });
    };

    // The toast lives at the app root, under the sheet's modal: show it once the sheet has gone.
    setTimeout(() => showUndo({
      message: `${tpl.name} deleted`,
      onUndo: putBack,
      onCommit: async () => {
        try {
          await deleteWorkoutTemplate(id);
          pendingTemplateDeletes.current.delete(id);
        } catch {
          putBack();
          haptic('warning');
          setDeleteError(`Couldn't delete ${tpl.name}. It's back in My workouts.`);
        }
      },
    }), SHEET_CLOSE_MS);
  }, [showUndo]);

  // ── The button for an empty workout ────────────────────────────────────────
  // Up while there is a workout to go back to, and otherwise once you scroll past the stack
  const [barH, setBarH] = useState(72);
  const [scrolledPast, setScrolledPast] = useState(false);
  const barUp = launcher.isActive || scrolledPast;
  const past = useSharedValue(false);
  const onScroll = useAnimatedScrollHandler((e) => {
    const now = e.contentOffset.y > BAR_FROM;
    if (now === past.get()) return;
    past.set(now);
    scheduleOnRN(setScrolledPast, now);
  });
  const bar = useSharedValue(0);
  useEffect(() => { bar.set(withSpring(barUp ? 1 : 0, spring.smooth)); }, [barUp, bar]);
  const barStyle = useAnimatedStyle(() => ({ opacity: bar.get(), transform: [{ translateY: (1 - bar.get()) * barH }] }));

  // ── Your workouts and what you did lately (need an account and a network) ───
  let saved: ReactNode;
  if (!uid) {
    saved = (
      <View>
        <SectionTitle>Keep your training</SectionTitle>
        <Txt variant="sub" tone="soft" style={s.words}>
          The starter kits work without an account. A free one saves your workouts, your records and your streak.
        </Txt>
        <Button label="Create a free account" variant="secondary" onPress={() => requireAccount(uid, 'profile')} style={s.wide} />
      </View>
    );
  } else if (status === 'loading') {
    saved = <LoadingState label="Loading your workouts" />;
  } else if (status === 'error') {
    saved = <ErrorState title="Couldn't load your workouts" onRetry={retry} />;
  } else {
    const most = Math.max(1, ...recent.map(log => log.total_volume ?? 0));
    saved = (
      <Animated.View entering={FadeIn}>
        <SectionTitle note={plans.mine.length > 0 ? String(plans.mine.length) : undefined}>My workouts</SectionTitle>
        {plans.mine.length === 0 ? (
          <>
            <Txt variant="sub" tone="soft" style={s.words}>Finish a workout and save it, and it waits for you here.</Txt>
            <Button label="Start empty workout" icon="add" variant="secondary" haptic={null} onPress={launcher.startBlank} style={s.wide} />
          </>
        ) : plans.mine.map((plan, i) => {
          const sub = `${plan.lastDone ? relativeDate(plan.lastDone) : 'Not done yet'}, about ${plan.minutes} min`;
          return (
            <Row
              key={plan.id}
              first={i === 0}
              big
              lead={<BodyThumb look={plan.look} />}
              title={plan.name}
              sub={sub}
              onPress={() => openPlan(plan)}
              accessibilityLabel={`${plan.name}. ${sub}`}
              accessibilityHint="Shows the lifts"
              right={<RoundPlay label={`Start ${plan.name}`} onPress={() => start(plan)} />}
            />
          );
        })}

        <SectionTitle>Done lately</SectionTitle>
        {!!deleteError && (
          <Animated.View entering={FadeIn} exiting={FadeOut} style={s.deleteError} accessibilityLiveRegion="polite">
            <Icon name="alert-circle-outline" size={20} color={c.danger} />
            <Txt variant="sub" tone="danger" style={{ flex: 1 }}>{deleteError}</Txt>
          </Animated.View>
        )}
        {recent.length === 0 && (
          <Txt variant="sub" tone="soft" style={s.words}>Finish your first workout to see what you moved, set by set.</Txt>
        )}
        {recent.map((log, i) => {
          const records = liftsWithRecord(log);
          return (
            <Animated.View key={log.id ?? i} layout={LinearTransition} entering={FadeIn} exiting={FadeOut}>
              <Row
                first={i === 0}
                big
                chevron
                title={log.workout_name}
                sub={(
                  <Txt variant="sub" tone="muted" numberOfLines={2} style={{ marginTop: 4 }}>
                    {[log.logged_at && relativeDate(log.logged_at), log.duration && fmtDuration(log.duration)].filter(Boolean).join(', ')}
                    {records > 0 && <>, <Text style={{ fontFamily: font.bold, color: c.accent }}>{plural(records, 'record')}</Text></>}
                  </Txt>
                )}
                onPress={() => openSession(log)}
                accessibilityHint="Shows every set"
                right={(
                  <View style={s.moved}>
                    <Num value={shortVolume(log.total_volume ?? 0)} unit="lb" />
                    <View style={{ alignSelf: 'stretch', marginTop: 4 }}><Bar height={7} color={c.violet} value={(log.total_volume ?? 0) / most} /></View>
                  </View>
                )}
              />
            </Animated.View>
          );
        })}
      </Animated.View>
    );
  }

  const page = opened && (cards.find(p => p.id === opened.id) ?? opened);

  return (
    <Screen>
      <Animated.ScrollView
        onLayout={e => setViewport(e.nativeEvent.layout.height)}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: barH + space.sm }}
        showsVerticalScrollIndicator={false}
        refreshControl={uid
          ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.textMuted} colors={[c.text]} progressBackgroundColor={c.panel} />
          : undefined}
      >
        <View style={{ minHeight: launcher.isActive ? viewport - barH : viewport }}>
          <View style={s.header}>
            <Big size={34} black accessibilityRole="header">Train</Big>
            {ready && (
              <View style={{ alignItems: 'flex-end' }}>
                <Txt variant="subStrong" maxFontSizeMultiplier={1.3} style={{ lineHeight: 18 }}>Card {front + 1} of {cards.length}</Txt>
                <Txt variant="caption" tone="muted" maxFontSizeMultiplier={1.3} style={{ lineHeight: 16 }}>Swipe for the next</Txt>
              </View>
            )}
          </View>
          <DeckPills cards={ready ? cards : []} activeId={cards[front]?.id ?? null} onPick={id => deck.current?.jumpTo(id)} />
          <View style={s.deck}>
            {ready
              ? (
                <WorkoutDeck
                  ref={deck}
                  plans={cards}
                  nextId={plans.next.id}
                  onActive={setActiveId}
                  onStart={start}
                  onOpen={openPlan}
                  onEdit={editPlan}
                  onInvite={invite}
                />
              )
              : <ActivityIndicator color={c.textMuted} style={{ flex: 1 }} />}
          </View>
          <LinkUpEntryCard />
        </View>

        <View style={s.details}>
          {saved}
          <RookiePathCard onPress={() => setRookieOpen(true)} />
        </View>
      </Animated.ScrollView>

      <Animated.View
        pointerEvents={barUp ? 'box-none' : 'none'}
        accessibilityElementsHidden={!barUp}
        importantForAccessibility={barUp ? 'auto' : 'no-hide-descendants'}
        aria-hidden={!barUp}
        onLayout={e => setBarH(e.nativeEvent.layout.height)}
        style={[s.bar, barStyle]}
      >
        <StartBar isActive={launcher.isActive} onStart={launcher.startBlank} onResume={launcher.resume} />
      </Animated.View>

      {page && (
        <OpenCard
          plan={page}
          visible={openedVisible}
          editing={editing}
          onEditing={(on) => {
            if (on && !uid) { setOpenedVisible(false); requireAccount(uid, 'workout', { afterModal: true }); return; }
            setEditing(on);
          }}
          onClose={closeOpened}
          onStart={() => start(page)}
          onInvite={() => afterPage(invite)}
          onOpenLift={id => afterPage(() => router.push({ pathname: '/exercise/[id]', params: { id } }))}
          onDelete={page.source.kind === 'mine' ? () => { if (page.source.kind === 'mine') deleteTemplate(page.source.template); } : undefined}
          onSave={edit => saveEdit(page, edit)}
        />
      )}
      {session && <PastWorkout log={session} visible={sessionOpen} onClose={() => setSessionOpen(false)} onDelete={deleteSession} />}
      <RookiePathSheet visible={rookieOpen} onClose={() => setRookieOpen(false)} />
    </Screen>
  );
}

const useStyles = makeStyles(c => ({
  header: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.md, rowGap: 6,
    minHeight: 46, paddingTop: 2, paddingBottom: 10, paddingHorizontal: layout.screenPad,
  },
  deck: { flex: 1, minHeight: DECK_MIN_HEIGHT, marginBottom: 12 },
  details: { paddingHorizontal: layout.screenPad },
  words: { fontSize: 16, lineHeight: 22 },
  wide: { marginTop: 14, marginHorizontal: layout.dockPad - layout.screenPad },
  moved: { width: 92, alignItems: 'flex-end' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 8, paddingBottom: 10, paddingHorizontal: layout.dockPad, backgroundColor: c.bg },
  deleteError: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
}));
