/**
 * The live workout logger, used one-handed mid-set: big targets, last time's
 * numbers one tap away, Add exercise and Finish pinned under the thumb. After
 * saving it turns into the summary. During a Link Up it also shows the group
 * live and reports your sets and PRs to them.
 */

import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { LinkUpBar, PartnerToast } from '@/components/LinkUpBar';
import { hasDetailPage } from '@/components/train/format';
import { EmptyState, LoadingState, Screen } from '@/components/ui/Screen';
import { useUndoToast } from '@/components/ui/UndoToast';
import { ActionBar } from '@/components/workout/ActionBar';
import { ExercisePanel, type ExercisePanelActions } from '@/components/workout/ExercisePanel';
import { ExercisePicker } from '@/components/workout/ExercisePicker';
import {
  countDone, fmtDiff, hasReps, refBest, setTop, volumeOf, type Ghost,
} from '@/components/workout/format';
import { listEnter, listExit, listLayout } from '@/components/workout/layout';
import { PRToast } from '@/components/workout/PRToast';
import { useKeyboardReveal } from '@/components/workout/useKeyboardReveal';
import { WorkoutHeader } from '@/components/workout/WorkoutHeader';
import { ExerciseSheet, RirSheet, SetSheet } from '@/components/workout/WorkoutSheets';
import { WorkoutSummary, type SummaryData } from '@/components/workout/WorkoutSummary';
import type { Exercise } from '@/constants/exercises';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { fetchWorkoutTemplateById, insertWorkoutLog, updateTemplateProgress } from '@/lib/database';
import {
  bestByExercise, finishLinkUp, liveStats, postLinkUpEvent, sessionBest, setActiveLinkUp,
  updateMyStats, useActiveLinkUp, useLinkUpLive, type LinkUpEvent,
} from '@/lib/linkUp';
import { refreshProgress, useProgress } from '@/lib/progressData';
import { topWeight } from '@/lib/sets';
import { useFavorites } from '@/lib/useFavorites';
import { useWorkout, type SetType, type WorkSet, type WorkoutExercise } from '@/lib/workoutContext';
import { haptic, layout, makeStyles, space } from '@/theme';

/** Sheets take about this long to slide away; the undo toast waits so it isn't hidden behind one. */
const SHEET_CLOSE_MS = 360;
/** Partners see your totals shortly after you stop typing. */
const STATS_DEBOUNCE_MS = 1200;

type SetSheetTarget = { exUid: string; setId: string; number: number; exName: string; type: SetType; onlySet: boolean };
type ExSheetTarget = { uid: string; name: string; setCount: number; unilateral: boolean };
type Hidden = { sets: ReadonlySet<string>; exercises: ReadonlySet<string> };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function WorkoutScreen() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const uid = userId ?? '';
  const showUndo = useUndoToast();
  const { favorites, toggle: toggleFavorite } = useFavorites();
  const {
    isActive, startedAt, getElapsed, exercises, startWorkout, loadTemplate, endWorkout,
    workoutName, setWorkoutName, templateId, addExercise, removeExercise,
    updateSet, deleteSet, completeSet, addSet, changeSetType, toggleUnilateral,
  } = useWorkout();
  const { templateId: paramTemplateId } = useLocalSearchParams<{ templateId?: string }>();
  const { scrollRef, contentRef, reveal, onScroll, onLayout } = useKeyboardReveal();

  // ── Startup: resume the active workout, load a saved one, or start blank ───
  const [loadingTemplate, setLoadingTemplate] = useState(() => !isActive && !!paramTemplateId);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (isActive) return;
    if (!paramTemplateId) { startWorkout(); return; }
    fetchWorkoutTemplateById(paramTemplateId)
      .then(tpl => {
        if (!tpl) { startWorkout(); return; }
        loadTemplate(
          tpl.exercises.map(e => ({
            exId: e.exercise_id,
            name: e.name,
            muscle: e.muscle,
            prevWeight: e.prev_weight ? String(e.prev_weight) : '',
            prevReps: e.prev_reps ? String(e.prev_reps) : '',
            unilateral: e.unilateral,
          })),
          tpl.name,
          tpl.id,
        );
      })
      .catch(() => startWorkout())
      .finally(() => setLoadingTemplate(false));
  }, [isActive, paramTemplateId, startWorkout, loadTemplate]);

  // ── Deletes wait for the undo toast: hidden now, removed in onCommit ───────
  const [hidden, setHidden] = useState<Hidden>({ sets: new Set(), exercises: new Set() });
  const hide = useCallback((kind: keyof Hidden, id: string) => {
    setHidden(h => ({ ...h, [kind]: new Set(h[kind]).add(id) }));
  }, []);
  const unhide = useCallback((kind: keyof Hidden, id: string) => {
    setHidden(h => {
      const next = new Set(h[kind]);
      next.delete(id);
      return { ...h, [kind]: next };
    });
  }, []);

  /** The workout as the person sees it: what is pending delete is already gone. */
  const visible = useMemo(() => exercises
    .filter(ex => !hidden.exercises.has(ex.uid))
    .map(ex => (ex.sets.some(st => hidden.sets.has(st.id))
      ? { ...ex, sets: ex.sets.filter(st => !hidden.sets.has(st.id)) }
      : ex))
    .filter(ex => ex.sets.length > 0), [exercises, hidden]);

  const setsDone = countDone(visible);
  const setsTotal = visible.reduce((n, ex) => n + ex.sets.length, 0);
  const volume = volumeOf(visible);

  // ── PR toast ───────────────────────────────────────────────────────────────
  const [prToast, setPrToast] = useState<{ name: string; diff: string; key: number } | null>(null);
  const showPR = useCallback((name: string, diff: string) => {
    haptic('success');
    AccessibilityInfo.announceForAccessibility(`New personal record on ${name}, ${diff} pounds over your best`);
    setPrToast({ name, diff, key: Date.now() });
  }, []);
  const clearPR = useCallback(() => setPrToast(null), []);

  // ── Link Up (live partner workout) ─────────────────────────────────────────
  const linkUp = useActiveLinkUp();
  const lsid = linkUp?.sessionId ?? null;

  // A Link Up PR means beating your own logged history, so load it
  const { data: progressData } = useProgress();
  useEffect(() => { if (lsid && uid) void refreshProgress(uid); }, [lsid, uid]);
  const prHistory = useMemo(() => bestByExercise(progressData?.workouts ?? []), [progressData?.workouts]);

  const [partnerToast, setPartnerToast] = useState<LinkUpEvent | null>(null);
  const onPartnerEvent = useCallback((e: LinkUpEvent) => {
    if (e.kind === 'set') return; // sets show quietly in the bar
    haptic(e.kind === 'pr' ? 'medium' : 'light');
    setPartnerToast(e);
  }, []);
  const clearPartner = useCallback(() => setPartnerToast(null), []);
  const live = useLinkUpLive(lsid, uid, onPartnerEvent);

  // Keep my running totals in the session so partners see them
  useEffect(() => {
    if (!lsid || !uid) return;
    const t = setTimeout(() => { updateMyStats(lsid, uid, liveStats(visible, prHistory)).catch(() => {}); }, STATS_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [visible, lsid, uid, prHistory]);

  // ── Sets ───────────────────────────────────────────────────────────────────
  const onCompleteSet = useCallback((ex: WorkoutExercise, set: WorkSet, ghost: Ghost): boolean => {
    // Empty fields take the suggested numbers, so repeating last time is one tap
    const fill: Partial<WorkSet> = {};
    if (!set.weight && ghost.weight) fill.weight = ghost.weight;
    if (!set.reps && ghost.reps) fill.reps = ghost.reps;
    const eff = { ...set, ...fill };
    if (!hasReps(ex, eff)) return false;
    if (fill.weight !== undefined || fill.reps !== undefined) updateSet(ex.uid, set.id, fill);
    completeSet(ex.uid, set.id);

    const w = topWeight(eff.weight, ex.unilateral ? (eff.rWeight || eff.weight) : undefined);
    if (lsid && uid) {
      const reps = eff.reps || eff.rReps || '0';
      postLinkUpEvent(lsid, uid, 'set', { exercise: ex.name, weight: w, reps }).catch(() => {});
      const history = prHistory.get(ex.name.toLowerCase()) ?? 0;
      const before = Math.max(history, sessionBest(ex));
      if (history > 0 && w > before && (parseInt(reps, 10) || 0) > 0) {
        showPR(ex.name, String(Math.round((w - before) * 10) / 10));
        postLinkUpEvent(lsid, uid, 'pr', { exercise: ex.name, weight: w, reps }).catch(() => {});
        return true;
      }
    } else {
      const best = refBest(ex);
      if (best > 0 && w > best) { showPR(ex.name, fmtDiff(w, best)); return true; }
    }
    haptic('medium');
    return true;
  }, [updateSet, completeSet, lsid, uid, prHistory, showPR]);

  // ── Sheets ─────────────────────────────────────────────────────────────────
  const [setSheet, setSetSheet] = useState<SetSheetTarget | null>(null);
  const [setSheetOpen, setSetSheetOpen] = useState(false);
  const [exSheet, setExSheet] = useState<ExSheetTarget | null>(null);
  const [exSheetOpen, setExSheetOpen] = useState(false);
  const [rirOpen, setRirOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerKey, setPickerKey] = useState(0);

  // Panels read the latest workout through this ref so their callbacks stay stable
  const visibleRef = useRef(visible);
  useEffect(() => { visibleRef.current = visible; }, [visible]);

  const actions = useMemo<ExercisePanelActions>(() => ({
    onChangeSet: updateSet,
    onCompleteSet,
    onAddSet: addSet,
    onFocusRow: reveal,
    onRirHelp: () => { Keyboard.dismiss(); setRirOpen(true); },
    onOpenSet: (exUid, setId) => {
      const ex = visibleRef.current.find(e => e.uid === exUid);
      const i = ex?.sets.findIndex(st => st.id === setId) ?? -1;
      if (!ex || i < 0) return;
      Keyboard.dismiss();
      setSetSheet({ exUid, setId, number: i + 1, exName: ex.name, type: ex.sets[i].type, onlySet: ex.sets.length === 1 });
      setSetSheetOpen(true);
    },
    onOpenExercise: exUid => {
      const ex = visibleRef.current.find(e => e.uid === exUid);
      if (!ex) return;
      Keyboard.dismiss();
      setExSheet({ uid: ex.uid, name: ex.name, setCount: ex.sets.length, unilateral: !!ex.unilateral });
      setExSheetOpen(true);
    },
  }), [updateSet, onCompleteSet, addSet, reveal]);

  const deleteFromSheet = () => {
    const t = setSheet;
    if (!t) return;
    setSetSheetOpen(false);
    // The workout keeps no empty exercises, so the only set takes its exercise with it
    const kind: keyof Hidden = t.onlySet ? 'exercises' : 'sets';
    const id = t.onlySet ? t.exUid : t.setId;
    hide(kind, id);
    setTimeout(() => showUndo({
      message: t.onlySet ? `Set deleted. ${t.exName} removed from the workout.` : `Set ${t.number} deleted`,
      onUndo: () => unhide(kind, id),
      onCommit: () => { deleteSet(t.exUid, t.setId); unhide(kind, id); },
    }), SHEET_CLOSE_MS);
  };

  const removeFromSheet = () => {
    const t = exSheet;
    if (!t) return;
    setExSheetOpen(false);
    hide('exercises', t.uid);
    setTimeout(() => showUndo({
      message: `${t.name} removed`,
      onUndo: () => unhide('exercises', t.uid),
      onCommit: () => { removeExercise(t.uid); unhide('exercises', t.uid); },
    }), SHEET_CLOSE_MS);
  };

  const exSheetLive = visible.find(e => e.uid === exSheet?.uid);

  // A ref, not state: two taps handled before a re-render would both pass a state check and open it twice
  const openingInfo = useRef(false);
  const openInfo = (id: string) => {
    if (openingInfo.current) return;
    openingInfo.current = true;
    setExSheetOpen(false);
    setTimeout(() => {
      openingInfo.current = false;
      router.push({ pathname: '/exercise/[id]', params: { id } });
    }, SHEET_CLOSE_MS);
  };

  // ── Exercise picker ────────────────────────────────────────────────────────
  const openPicker = () => {
    Keyboard.dismiss();
    setPickerKey(k => k + 1);
    setPickerOpen(true);
  };

  const onAddExercise = useCallback((ex: Exercise) => {
    addExercise({ id: ex.id, name: ex.name, muscle: ex.muscle });
    setPickerOpen(false);
    // Bring the new exercise into view once the picker has gone
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), SHEET_CLOSE_MS);
  }, [addExercise, scrollRef]);

  // ── Finish ─────────────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<'active' | 'summary'>('active');
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const handleFinish = () => {
    Keyboard.dismiss();
    // Guests can try the full logger; saving needs an account. The workout stays on the phone meanwhile.
    if (!uid && visible.length > 0) { requireAccount(uid, 'workout'); return; }

    const save = async () => {
      if (savingRef.current || !uid) return;
      savingRef.current = true;
      setSaving(true);
      const exs = visible;
      const seconds = getElapsed();
      const name = workoutName.trim()
        || `Workout – ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
      const totalVolume = volumeOf(exs);
      const setsDetail = exs
        .map(ex => {
          const prevW = parseFloat(ex.prevWeight) || 0;
          return {
            exercise_id: ex.exId,
            name: ex.name,
            muscle: ex.muscle,
            ...(ex.unilateral ? { unilateral: true } : {}),
            sets: ex.sets
              .filter(st => st.done)
              .map(st => ({
                type: st.type,
                weight: st.weight,
                reps: st.reps,
                ...(ex.unilateral ? { r_weight: st.rWeight ?? '', r_reps: st.rReps ?? '' } : {}),
                is_pr: prevW > 0 && setTop(ex, st) > prevW,
              })),
          };
        })
        .filter(ex => ex.sets.length > 0);

      try {
        await insertWorkoutLog({
          user_id: uid,
          workout_name: name,
          duration: seconds,
          exercises: exs.length,
          total_volume: totalVolume,
          sets_detail: setsDetail,
          ...(templateId ? { template_id: templateId } : {}),
        });

        if (templateId) {
          const updates = exs
            .filter(ex => ex.sets.some(st => st.done))
            .map(ex => {
              const done = ex.sets.filter(st => st.done);
              const best = done.reduce((b, st) => (setTop(ex, st) >= setTop(ex, b) ? st : b), done[0]);
              return { exerciseId: ex.exId, prevWeight: setTop(ex, best), prevReps: parseInt(best.reps, 10) || 0 };
            });
          // Next-time hints are a bonus: never fail the save over them
          await updateTemplateProgress(templateId, updates).catch(() => {});
        }

        haptic('success');

        // Link Up: report in, claim the bonus XP and show the group summary instead
        if (lsid) {
          await finishLinkUp(lsid, uid, liveStats(exs, prHistory)).catch(() => 0);
          setActiveLinkUp(null);
          endWorkout();
          router.replace({ pathname: '/partner/summary', params: { id: lsid } });
          return;
        }

        setSummary({ exercises: [...exs], seconds, workoutName: name, totalVolume });
        setPhase('summary');
      } catch {
        // The workout stays active (and on the phone), so nothing is lost
        Alert.alert(
          "Couldn't save your workout",
          'Check your connection and try again. Your workout stays on this phone until it saves.',
          [
            { text: 'Keep editing', style: 'cancel' },
            { text: 'Try again', isPreferred: true, onPress: () => { void save(); } },
          ],
        );
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    };

    if (visible.length === 0) {
      Alert.alert('End this workout?', 'Nothing is logged yet, so nothing will be saved.', [
        { text: 'Keep going', style: 'cancel', isPreferred: true },
        { text: 'End workout', style: 'destructive', onPress: () => { endWorkout(); router.back(); } },
      ]);
      return;
    }
    const open = visible.reduce((n, ex) => n + ex.sets.filter(st => !st.done).length, 0);
    Alert.alert(
      'Finish workout?',
      `${plural(visible.length, 'exercise')}, ${plural(setsDone, 'set')} done.`
        + (open > 0 ? ` ${plural(open, 'set')} not marked done won't be saved.` : ''),
      [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Save and finish', isPreferred: true, onPress: () => { void save(); } },
      ],
    );
  };

  // ── Back: an empty workout just ends; otherwise it keeps running ───────────
  const handleBack = () => {
    if (visible.length === 0) { endWorkout(); router.back(); return; }
    Alert.alert('Leave the workout running?', 'It keeps going and you can come back to it from Today.', [
      { text: 'Stay', style: 'cancel', isPreferred: true },
      { text: 'Leave', onPress: () => router.back() },
    ]);
  };

  const finishSummary = useCallback(() => { endWorkout(); router.back(); }, [endWorkout]);

  // ── Summary ────────────────────────────────────────────────────────────────
  if (phase === 'summary' && summary) {
    return (
      <>
        <Stack.Screen options={{ gestureEnabled: false }} />
        <WorkoutSummary data={summary} onDone={finishSummary} />
      </>
    );
  }

  // ── Logger ─────────────────────────────────────────────────────────────────
  const inLinkUp = !!lsid && !!uid;
  return (
    <Screen>
      <KeyboardDoneBar />
      <WorkoutHeader
        name={workoutName}
        onChangeName={setWorkoutName}
        onBack={handleBack}
        exercises={visible.length}
        setsDone={setsDone}
        setsTotal={setsTotal}
        volume={volume}
        live={inLinkUp}
      />
      {lsid && uid ? (
        <LinkUpBar live={live} myId={uid} onHype={() => { postLinkUpEvent(lsid, uid, 'hype').catch(() => {}); }} />
      ) : null}

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.fill}>
        {loadingTemplate ? (
          <LoadingState label="Loading your workout" />
        ) : (
          <ScrollView
            ref={scrollRef}
            onScroll={onScroll}
            onLayout={onLayout}
            scrollEventThrottle={32}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={s.content}
          >
            <View ref={contentRef} style={s.list}>
              {visible.length === 0 ? (
                <EmptyState
                  icon="barbell-outline"
                  title="No exercises yet"
                  body="Add your first exercise to start logging sets."
                />
              ) : visible.map(ex => (
                <Animated.View key={ex.uid} layout={listLayout} entering={listEnter} exiting={listExit}>
                  <ExercisePanel ex={ex} startedAt={startedAt ?? 0} actions={actions} />
                </Animated.View>
              ))}
            </View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>

      <ActionBar empty={visible.length === 0} saving={saving} onAdd={openPicker} onFinish={handleFinish} />

      <View pointerEvents="box-none" style={[s.toasts, { top: insets.top + space.sm }]}>
        {prToast && <PRToast key={prToast.key} name={prToast.name} diff={prToast.diff} onDone={clearPR} />}
        {partnerToast && (
          <PartnerToast key={partnerToast.id} event={partnerToast} card={live.cards.get(partnerToast.user_id)} onDone={clearPartner} />
        )}
      </View>

      <ExercisePicker
        key={pickerKey}
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onAdd={onAddExercise}
        favorites={favorites}
        onToggleFavorite={toggleFavorite}
      />
      {setSheet && (
        <SetSheet
          visible={setSheetOpen}
          onClose={() => setSetSheetOpen(false)}
          setNumber={setSheet.number}
          exerciseName={setSheet.exName}
          current={setSheet.type}
          onlySet={setSheet.onlySet}
          onSelectType={t => { changeSetType(setSheet.exUid, setSheet.setId, t); setSetSheetOpen(false); }}
          onDelete={deleteFromSheet}
        />
      )}
      {exSheet && (
        <ExerciseSheet
          visible={exSheetOpen}
          onClose={() => setExSheetOpen(false)}
          name={exSheet.name}
          setCount={exSheetLive?.sets.length ?? exSheet.setCount}
          unilateral={exSheetLive ? !!exSheetLive.unilateral : exSheet.unilateral}
          onInfo={exSheetLive && hasDetailPage(exSheetLive.exId) ? () => openInfo(exSheetLive.exId) : undefined}
          onToggleUnilateral={() => toggleUnilateral(exSheet.uid)}
          onRemove={removeFromSheet}
        />
      )}
      <RirSheet visible={rirOpen} onClose={() => setRirOpen(false)} />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  fill: { flex: 1 },
  content: { paddingHorizontal: layout.screenPad, paddingBottom: space.xl, flexGrow: 1 },
  list: { gap: space.md },
  toasts: { position: 'absolute', left: layout.screenPad, right: layout.screenPad, gap: space.sm },
}));
