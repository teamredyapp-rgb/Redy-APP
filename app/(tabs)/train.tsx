/**
 * Train: start (or resume) a workout, swipe through the free kits and saved
 * workouts as a deck of cards, Link Up with friends, the "My workouts" list,
 * your recent sessions and the programs preview.
 */

import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, RefreshControl, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { LinkUpEntryCard } from '@/components/LinkUpEntryCard';
import { useWorkoutLauncher } from '@/components/log/useWorkoutLauncher';
import { ActionButton } from '@/components/train/ActionButton';
import { fmtDuration, fmtVolume, plural, relativeDate } from '@/components/train/format';
import { RookiePathCard, RookiePathSheet } from '@/components/train/RookiePath';
import { RoutineDeck, type DeckRoutine } from '@/components/train/RoutineDeck';
import { SessionSheet } from '@/components/train/SessionSheet';
import { StartBar } from '@/components/train/StartBar';
import { WorkoutPreviewSheet, WorkoutRow, type PreviewExercise } from '@/components/train/WorkoutPreview';
import { ListRow, Panel, SectionLabel, Txt } from '@/components/ui';
import { EmptyState, ErrorState, LoadingState, Screen, TabHeader } from '@/components/ui/Screen';
import { useUndoToast } from '@/components/ui/UndoToast';
import { useTabBarSpace } from '@/components/ui/useTabBarSpace';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { previewDeck } from '@/lib/devShortcuts';
import {
  deleteWorkoutLog,
  deleteWorkoutTemplate,
  fetchRecentWorkoutLogs,
  fetchWorkoutTemplates,
  type WorkoutLog,
  type WorkoutTemplateWithExercises,
} from '@/lib/database';
import { refreshProgress, useProgress } from '@/lib/progressData';
import { QUICK_START_TEMPLATES, type QuickStartTemplate } from '@/lib/quickStartTemplates';
import { haptic, layout, makeStyles, minHit, space, useTheme } from '@/theme';

const RECENT_COUNT = 3;
/** Time for a sheet to slide away before another screen is pushed over it. */
const SHEET_CLOSE_MS = 340;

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

type Preview = { kind: 'kit'; kit: QuickStartTemplate } | { kind: 'template'; tpl: WorkoutTemplateWithExercises };

const newestFirst = (a: WorkoutLog, b: WorkoutLog) => (b.logged_at ?? '').localeCompare(a.logged_at ?? '');
const kitMeta = (k: QuickStartTemplate) => `${k.muscle} · ${plural(k.exercises.length, 'exercise')} · ${k.duration.replace('~', '')}`;
/** Rough length of a saved workout: about 8 minutes an exercise, at least 20. */
const estMinutes = (n: number) => `about ${Math.max(20, n * 8)} min`;

function previewContent(p: Preview): { title: string; meta: string; exercises: PreviewExercise[] } {
  if (p.kind === 'kit') {
    return {
      title: p.kit.name,
      meta: kitMeta(p.kit),
      exercises: p.kit.exercises.map((ex, i) => ({ key: `${ex.exId}-${i}`, exId: ex.exId, name: ex.name, detail: plural(ex.sets, 'set') })),
    };
  }
  return {
    title: p.tpl.name,
    meta: [
      plural(p.tpl.exercises.length, 'exercise'),
      estMinutes(p.tpl.exercises.length),
      p.tpl.last_performed ? `last done ${relativeDate(p.tpl.last_performed).toLowerCase()}` : 'not done yet',
    ].join(' · '),
    exercises: p.tpl.exercises.map((ex, i) => ({
      key: `${ex.exercise_id}-${i}`,
      exId: ex.exercise_id,
      name: ex.name,
      detail: ex.prev_weight ? `last ${ex.prev_weight} × ${ex.prev_reps ?? 0}` : undefined, // lbs × reps
    })),
  };
}

// ─── Section heading with an optional count ────────────────────────────────────

function SectionHead({ label, count }: { label: string; count?: string }) {
  const s = useStyles();
  return (
    <View style={s.sectionHead}>
      <SectionLabel>{label}</SectionLabel>
      {!!count && <Txt variant="numSm" tone="muted">{count}</Txt>}
    </View>
  );
}

// ─── Screen ────────────────────────────────────────────────────────────────────

export default function TrainScreen() {
  const { c } = useTheme();
  const s = useStyles();
  const tabBarSpace = useTabBarSpace();
  const [startBarH, setStartBarH] = useState(70);
  const { userId } = useAuth();
  const uid = userId ?? '';
  const showUndo = useUndoToast();
  const { data: progress } = useProgress();
  const streak = progress?.streaks.training ?? 0;

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [templates, setTemplates] = useState<WorkoutTemplateWithExercises[]>([]);
  const [recent, setRecent] = useState<WorkoutLog[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [session, setSession] = useState<WorkoutLog | null>(null);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [rookieOpen, setRookieOpen] = useState(false);

  const closePreview = useCallback(() => setPreviewOpen(false), []);
  const launcher = useWorkoutLauncher(closePreview);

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

  // ── Actions ────────────────────────────────────────────────────────────────
  const openPreview = useCallback((p: Preview) => { setPreview(p); setPreviewOpen(true); }, []);
  const openSession = useCallback((log: WorkoutLog) => { setSession(log); setSessionOpen(true); }, []);

  const openExercise = useCallback((id: string) => {
    setPreviewOpen(false);
    setTimeout(() => router.push({ pathname: '/exercise/[id]', params: { id } }), SHEET_CLOSE_MS);
  }, []);

  // The deck: the free kits, then your saved workouts, in the order the lists below use
  const { startKit, startTemplate } = launcher;
  const routines = useMemo<DeckRoutine[]>(() => previewDeck([
    ...QUICK_START_TEMPLATES.map(kit => ({
      id: kit.id,
      kind: 'Free kit',
      title: kit.name,
      meta: `${plural(kit.exercises.length, 'exercise')} · ${kit.duration.replace('~', '')}`,
      exercises: kit.exercises.map((ex, i) => ({ key: `${ex.exId}-${i}`, name: ex.name })),
      onStart: () => startKit(kit),
      onOpen: () => openPreview({ kind: 'kit', kit }),
    })),
    ...templates.map(tpl => ({
      id: tpl.id,
      kind: 'My workout',
      title: tpl.name,
      meta: `${plural(tpl.exercises.length, 'exercise')} · ${estMinutes(tpl.exercises.length)}`,
      exercises: tpl.exercises.map((ex, i) => ({ key: `${ex.exercise_id}-${i}`, name: ex.name })),
      onStart: () => startTemplate(tpl),
      onOpen: () => openPreview({ kind: 'template', tpl }),
    })),
  ]), [templates, startKit, startTemplate, openPreview]);

  const startPreview = useCallback(() => {
    if (!preview) return;
    if (preview.kind === 'kit') launcher.startKit(preview.kit);
    else launcher.startTemplate(preview.tpl);
  }, [preview, launcher]);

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
    setPreviewOpen(false);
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

  // ── Header ─────────────────────────────────────────────────────────────────
  const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const streakView = streak > 0 ? (
    <View style={s.streak} accessible accessibilityLabel={`Training streak: ${plural(streak, 'day')}`}>
      <Ionicons name="flash-outline" size={20} color={c.accentFg} />
      <Txt variant="num">{streak}</Txt>
      <Txt variant="caption" tone="muted">{streak === 1 ? 'day' : 'days'}</Txt>
    </View>
  ) : undefined;

  // ── Saved workouts + recent sessions (need an account and a network) ───────
  let saved: ReactNode;
  if (!uid) {
    saved = (
      <Panel>
        <EmptyState
          icon="person-outline"
          title="Keep your training with a free account"
          body="Kits and empty workouts work without one. An account saves your sessions, your own workouts and your streak."
        />
        <ActionButton
          label="Create a free account"
          variant="secondary"
          size="md"
          onPress={() => requireAccount(uid, 'profile')}
          style={s.emptyAction}
        />
      </Panel>
    );
  } else if (status === 'loading') {
    saved = <LoadingState label="Loading your workouts" />;
  } else if (status === 'error') {
    saved = <ErrorState title="Couldn't load your workouts" onRetry={retry} />;
  } else {
    saved = (
      <Animated.View entering={FadeIn} style={s.sections}>
        <View>
          <SectionHead label="My workouts" count={templates.length > 0 ? String(templates.length) : undefined} />
          <Panel style={s.listPanel}>
            {templates.length === 0 ? (
              <>
                <EmptyState
                  icon="bookmark-outline"
                  title="No saved workouts yet"
                  body="When you finish a workout, save it as a template and it shows up here, ready to start in one tap."
                />
                <ActionButton
                  label="Start empty workout"
                  variant="secondary"
                  size="md"
                  icon="add"
                  onPress={launcher.startBlank}
                  style={s.emptyAction}
                />
              </>
            ) : templates.map((tpl, i) => (
              <WorkoutRow
                key={tpl.id}
                title={tpl.name}
                sub={[
                  plural(tpl.exercises.length, 'exercise'),
                  estMinutes(tpl.exercises.length),
                  tpl.last_performed ? relativeDate(tpl.last_performed) : 'not done yet',
                ].join(' · ')}
                onOpen={() => openPreview({ kind: 'template', tpl })}
                onStart={() => launcher.startTemplate(tpl)}
                divider={i < templates.length - 1}
              />
            ))}
          </Panel>
        </View>

        <View>
          <SectionHead label="Recent sessions" />
          {!!deleteError && (
            <Animated.View entering={FadeIn} exiting={FadeOut} style={s.deleteError} accessibilityLiveRegion="polite">
              <Ionicons name="alert-circle-outline" size={20} color={c.danger} />
              <Txt variant="sub" tone="danger" style={s.flex}>{deleteError}</Txt>
            </Animated.View>
          )}
          <Panel style={s.listPanel}>
            {recent.length === 0 ? (
              <>
                <EmptyState
                  icon="barbell-outline"
                  title="Your sessions show up here"
                  body="Finish your first workout to see its volume, sets and PRs."
                />
                <ActionButton
                  label={`Start ${QUICK_START_TEMPLATES[0].name}`}
                  variant="secondary"
                  size="md"
                  icon="play"
                  onPress={() => launcher.startKit(QUICK_START_TEMPLATES[0])}
                  style={s.emptyAction}
                />
              </>
            ) : recent.map((log, i) => (
              <Animated.View key={log.id ?? i} layout={LinearTransition} entering={FadeIn} exiting={FadeOut}>
                <ListRow
                  icon="barbell-outline"
                  title={log.workout_name}
                  sub={[
                    log.logged_at ? relativeDate(log.logged_at) : null,
                    log.duration ? fmtDuration(log.duration) : null,
                    log.total_volume ? fmtVolume(log.total_volume) : null,
                  ].filter(Boolean).join(' · ')}
                  onPress={() => openSession(log)}
                  divider={i < recent.length - 1}
                />
              </Animated.View>
            ))}
          </Panel>
        </View>
      </Animated.View>
    );
  }

  const previewData = preview ? previewContent(preview) : null;

  return (
    <Screen>
      <TabHeader title="Train" label={dateLabel} right={streakView} />

      <ScrollView
        contentContainerStyle={[s.content, { paddingBottom: tabBarSpace + startBarH + space.xl }]}
        showsVerticalScrollIndicator={false}
        refreshControl={uid
          ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.textMuted} colors={[c.text]} progressBackgroundColor={c.panel} />
          : undefined}
      >
        <View>
          <SectionHead label="Workouts" count={plural(routines.length, 'workout')} />
          <RoutineDeck routines={routines} />
        </View>

        <LinkUpEntryCard />

        {saved}

        <View>
          <SectionHead label="Programs" />
          <RookiePathCard onPress={() => setRookieOpen(true)} />
        </View>
      </ScrollView>

      {/* Floats over the list, just above the tab bar */}
      <View
        pointerEvents="box-none"
        onLayout={e => setStartBarH(e.nativeEvent.layout.height)}
        style={{ position: 'absolute', left: 0, right: 0, bottom: tabBarSpace }}
      >
        <StartBar isActive={launcher.isActive} onStart={launcher.startBlank} onResume={launcher.resume} />
      </View>

      {previewData && (
        <WorkoutPreviewSheet
          visible={previewOpen}
          onClose={closePreview}
          title={previewData.title}
          meta={previewData.meta}
          exercises={previewData.exercises}
          onStart={startPreview}
          onOpenExercise={openExercise}
          onDelete={preview?.kind === 'template' ? () => deleteTemplate(preview.tpl) : undefined}
        />
      )}
      <SessionSheet log={session} visible={sessionOpen} onClose={() => setSessionOpen(false)} onDelete={deleteSession} />
      <RookiePathSheet visible={rookieOpen} onClose={() => setRookieOpen(false)} />
    </Screen>
  );
}

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  content: { paddingHorizontal: layout.screenPad, paddingTop: space.xs, paddingBottom: space.xxxl, gap: space.xxl },
  sections: { gap: space.xxl },
  sectionHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md,
  },
  listPanel: { paddingVertical: space.xs },
  emptyAction: { alignSelf: 'center', marginBottom: space.lg },
  streak: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: minHit },
  deleteError: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.md,
    paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: c.line,
  },
}));
