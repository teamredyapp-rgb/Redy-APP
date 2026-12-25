/**
 * The live workout, one set at a time: the lift and the muscles it works, the
 * numbers for the set in front of you, and Log under the thumb. The rest timer runs
 * in the header. After saving it turns into the summary. During a Link Up it also
 * shows the group live and reports your sets and records to them.
 */

import { uuid } from 'expo';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, BackHandler, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CARD_OVERLAP, LinkUpBar, PartnerToast } from '@/components/LinkUpBar';
import { hasDetailPage, plural } from '@/components/train/format';
import { Button, PressableScale, Txt } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { LoadingState, Screen } from '@/components/ui/Screen';
import { CLOSE_MS } from '@/components/ui/Sheet';
import { useUndoToast } from '@/components/ui/UndoToast';
import { FinishSheet } from '@/components/workout/FinishSheet';
import { FirstLift } from '@/components/workout/FirstLift';
import { bestSet, countDone, hasReps, liftInFocus, nextLift, volumeOf } from '@/components/workout/format';
import { Keypad, press, type Key } from '@/components/workout/Keypad';
import { LiftList } from '@/components/workout/LiftList';
import { LiftStage } from '@/components/workout/LiftStage';
import { NextLine, type NextUp } from '@/components/workout/NextLine';
import { change, NowCard, useSide, valueOf, type Field } from '@/components/workout/NowCard';
import { RestPage } from '@/components/workout/RestPage';
import { useWorkoutPrompt } from '@/components/workout/useWorkoutPrompt';
import { WorkoutHead, WorkoutProgress } from '@/components/workout/WorkoutHead';
import { ExerciseSheet, NameSheet, RirSheet, SetSheet } from '@/components/workout/WorkoutSheets';
import { WorkoutSummary, type SummaryData } from '@/components/workout/WorkoutSummary';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { fetchWorkoutLogsSince, fetchWorkoutTemplateById, insertWorkoutLog, updateTemplateProgress } from '@/lib/database';
import {
  bestBefore, buildHistory, filled, lastTime, numbersOf, pastOf, recordsOf, recordSize, setsLikeLastTime, suggestion, topRecord,
} from '@/lib/liftHistory';
import {
  bestByExercise, finishLinkUp, liveStats, postLinkUpEvent, sessionBest, setActiveLinkUp,
  updateMyStats, useActiveLinkUp, useLinkUpLive, type LinkUpEvent,
} from '@/lib/linkUp';
import { HISTORY_DAYS, refreshProgress, useProgress } from '@/lib/progressData';
import { useWorkout, type WorkSet, type WorkoutExercise } from '@/lib/workoutContext';
import { haptic, layout, makeStyles, space } from '@/theme';

/** Sheets take about this long to slide away; whatever comes next waits so it isn't hidden behind one. */
const SHEET_CLOSE_MS = CLOSE_MS + 40;
/** Partners see your totals shortly after you stop typing. */
const STATS_DEBOUNCE_MS = 1200;
/** Two taps this close are one: the button for the next set comes up in the same place. */
const DOUBLE_TAP_MS = 500;
const MAX_WEIGHT_CHARS = 6;
const MAX_REPS_CHARS = 3;

type SetTarget = { exUid: string; setId: string };

/** Every set is done, of this lift or of the workout. */
function AllDone({ title, line, onSet, onAdd }: { title: string; line: string; onSet: () => void; onAdd: () => void }) {
  const s = useStyles();
  return (
    <View style={s.allDone}>
      <Big size={34} black>{title}</Big>
      <Txt tone="soft" style={{ fontSize: 16, lineHeight: 21, marginTop: 6 }}>{line}</Txt>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
        <Button label="One more set" size="md" variant="secondary" haptic="select" onPress={onSet} style={{ flex: 1 }} />
        <Button label="Add a lift" size="md" variant="secondary" haptic="select" onPress={onAdd} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

export default function WorkoutScreen() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const uid = userId ?? '';
  const showUndo = useUndoToast();
  const { ask, prompt } = useWorkoutPrompt();
  const {
    draftId, isActive, startedAt, markFinished, exercises, startWorkout, loadTemplate, endWorkout,
    workoutName, setWorkoutName, templateId, addExercise, removeExercise, rest, skipRest,
    updateSet, deleteSet, completeSet, addSet, changeSetType, toggleUnilateral,
  } = useWorkout();
  const { templateId: paramTemplateId } = useLocalSearchParams<{ templateId?: string }>();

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

  // ── What you have done before ──────────────────────────────────────────────
  const { data: progressData } = useProgress();
  useEffect(() => { if (uid) void refreshProgress(uid); }, [uid]);
  /** The id it is saved under. Retries and reloads of this draft share it, within this account. */
  const logId = useMemo(() => (draftId && uid ? uuid.v5(draftId, uid) : null), [draftId, uid]);
  // Without this workout itself: a save can arrive while its answer gets lost
  const before = useMemo(() => progressData?.workouts.filter(w => w.id !== logId), [progressData?.workouts, logId]);
  const history = useMemo(() => buildHistory(before ?? []), [before]);

  // ── Where you are ──────────────────────────────────────────────────────────
  const [view, setView] = useState<'log' | 'lifts' | 'rest'>('log');
  /** The lift you went to yourself. Logging a set lets go of it: from there the workout moves on by itself. */
  const [picked, setPicked] = useState<string | null>(null);
  const [typing, setTyping] = useState<{ field: Field; over: boolean } | null>(null);
  const setsDone = countDone(exercises);
  const setsTotal = exercises.reduce((n, ex) => n + ex.sets.length, 0);
  const focus = liftInFocus(exercises, picked);
  const ex = focus?.ex ?? null;
  const past = ex ? pastOf(history, ex.name) : undefined;
  const set = ex && focus ? ex.sets[focus.index] : undefined;
  const suggested = ex && set ? suggestion(ex, focus!.index, past) : { weight: '', reps: '' };
  const [side, setSide] = useSide(ex?.unilateral ? set?.id : undefined);
  const following = ex ? nextLift(exercises, ex.uid) : null;

  const upNext = (lift: WorkoutExercise | null, asSet = false): NextUp | null => {
    if (!lift) return null;
    const i = Math.max(0, lift.sets.findIndex(x => !x.done));
    const numbers = suggestion(lift, i, pastOf(history, lift.name));
    return { name: asSet ? `Set ${i + 1}` : lift.name, weight: lift.sets[i].weight || numbers.weight, reps: lift.sets[i].reps || numbers.reps };
  };

  const goTo = (uidOfLift: string) => { haptic('select'); setPicked(uidOfLift); setTyping(null); setView('log'); };

  // ── Link Up (live partner workout) ─────────────────────────────────────────
  const linkUp = useActiveLinkUp();
  const lsid = linkUp?.sessionId ?? null;
  const prHistory = useMemo(() => bestByExercise(before ?? []), [before]);

  const [partnerToast, setPartnerToast] = useState<LinkUpEvent | null>(null);
  /** Your partner's card is on the screen, and says what they just did. */
  const cardShows = useRef(false);
  const onPartnerEvent = useCallback((e: LinkUpEvent) => {
    if (e.kind === 'set') return; // sets show quietly on the card
    haptic(e.kind === 'pr' ? 'medium' : 'light');
    if (e.kind === 'hype' || !cardShows.current) setPartnerToast(e);
  }, []);
  const clearPartner = useCallback(() => setPartnerToast(null), []);
  const live = useLinkUpLive(lsid, uid, onPartnerEvent);

  // Keep my running totals in the session so partners see them
  useEffect(() => {
    if (!lsid || !uid) return;
    const t = setTimeout(() => { updateMyStats(lsid, uid, liveStats(exercises, prHistory)).catch(() => {}); }, STATS_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [exercises, lsid, uid, prHistory]);

  // ── Logging a set ──────────────────────────────────────────────────────────
  const type = (field: Field) => { haptic('select'); setTyping({ field, over: true }); };

  const onKey = (key: Key) => {
    if (!typing || !ex || !set) return;
    const { field, over } = typing;
    const { typed, shown } = valueOf(ex, set, field, side, suggested);
    // Deleting starts from what you see, also when that is a suggestion
    const next = press(over ? shown : typed, key, { over, point: field === 'weight', max: field === 'weight' ? MAX_WEIGHT_CHARS : MAX_REPS_CHARS });
    updateSet(ex.uid, set.id, change(field, side, next));
    setTyping({ field, over: false });
  };

  const justLogged = useRef(false);
  const logSet = () => {
    if (!ex || !set || justLogged.current) return;
    // Numbers you left alone are the ones on screen, so repeating last time is one tap
    const eff = filled(ex, set, suggested);
    if (!hasReps(ex, eff)) {
      haptic('warning');
      AccessibilityInfo.announceForAccessibility('Enter your reps to log this set');
      setTyping({ field: 'reps', over: true });
      return;
    }
    justLogged.current = true;
    setTimeout(() => { justLogged.current = false; }, DOUBLE_TAP_MS);
    updateSet(ex.uid, set.id, eff);
    completeSet(ex.uid, set.id);

    const logged: WorkoutExercise = { ...ex, sets: ex.sets.map(x => (x.id === set.id ? { ...eff, done: true, doneAt: Date.now() } : x)) };
    const record = recordsOf(logged, past).get(set.id);

    if (lsid && uid) {
      const { weight, reps } = numbersOf(ex, eff);
      const moment = { exercise: ex.name, weight, reps: String(reps) };
      postLinkUpEvent(lsid, uid, 'set', moment).catch(() => {});
      const best = prHistory.get(ex.name.toLowerCase()) ?? 0;
      if (best > 0 && weight > Math.max(best, sessionBest(ex))) postLinkUpEvent(lsid, uid, 'pr', moment).catch(() => {});
    }

    setPicked(null);
    setTyping(null);
    if (record) {
      haptic('success');
      AccessibilityInfo.announceForAccessibility(`New record on ${ex.name}, up ${recordSize(record)}`);
      setView('rest');
    } else {
      haptic('medium');
      setView('log');
      if (setsDone + 1 === setsTotal) skipRest(); // nothing left to rest for
    }
  };

  /** The set you did last, for the rest page. */
  const latest = exercises.flatMap(e => e.sets.filter(x => x.done).map(x => ({ ex: e, set: x })))
    .reduce<{ ex: WorkoutExercise; set: WorkSet } | null>((a, b) => (!a || (b.set.doneAt ?? 0) > (a.set.doneAt ?? 0) ? b : a), null);
  // When the time is up the set comes back by itself
  const resting = view === 'rest' && rest && latest ? latest : null;

  // ── Sheets ─────────────────────────────────────────────────────────────────
  const [setTarget, setSetTarget] = useState<SetTarget | null>(null);
  const [setSheetOpen, setSetSheetOpen] = useState(false);
  const [liftTarget, setLiftTarget] = useState<string | null>(null);
  const [liftSheetOpen, setLiftSheetOpen] = useState(false);
  const [rirOpen, setRirOpen] = useState(false);
  const [naming, setNaming] = useState({ open: false, key: 0 });

  // What a sheet says stays as it was while it slides away, also when its set or lift is gone
  const sheetSet = useKept(useMemo(() => {
    const lift = exercises.find(e => e.uid === setTarget?.exUid);
    const index = lift?.sets.findIndex(x => x.id === setTarget?.setId) ?? -1;
    return lift && index >= 0 ? { lift, index, set: lift.sets[index] } : null;
  }, [exercises, setTarget]));
  const sheetLift = useKept(exercises.find(e => e.uid === liftTarget) ?? null);

  const openSet = (exUid: string, setId: string) => { setSetTarget({ exUid, setId }); setSetSheetOpen(true); };
  const openLift = (exUid: string) => { haptic('select'); setLiftTarget(exUid); setLiftSheetOpen(true); };

  const deleteFromSheet = () => {
    if (!sheetSet) return;
    const { lift, index, set: target } = sheetSet;
    setSetSheetOpen(false);
    setTyping(null);
    const onUndo = deleteSet(lift.uid, target.id);
    setTimeout(() => showUndo({
      message: lift.sets.length === 1 ? `Set deleted. ${lift.name} removed from the workout.` : `Set ${index + 1} deleted`,
      onUndo,
    }), SHEET_CLOSE_MS);
  };

  const removeFromSheet = () => {
    if (!sheetLift) return;
    setLiftSheetOpen(false);
    setTyping(null);
    const onUndo = removeExercise(sheetLift.uid);
    setTimeout(() => showUndo({ message: `${sheetLift.name} removed`, onUndo }), SHEET_CLOSE_MS);
  };

  // A ref, not state: two taps handled before a re-render would both pass a state check and open it twice
  const leaving = useRef(false);
  const openInfo = (id: string, wait: number) => {
    if (leaving.current) return;
    leaving.current = true;
    setLiftSheetOpen(false);
    setTimeout(() => {
      leaving.current = false;
      router.push({ pathname: '/exercise/[id]', params: { id } });
    }, wait);
  };
  const openPicker = (muscle?: string) => router.push({ pathname: '/add-lift', params: muscle ? { muscle } : {} });

  // ── Finish ─────────────────────────────────────────────────────────────────
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const savingRef = useRef(false);

  const leave = () => { endWorkout(); router.back(); };

  const handleFinish = () => {
    if (exercises.length === 0) { leave(); return; }
    // Guests can try the full logger; saving needs an account. The workout stays on the phone meanwhile.
    if (!uid && setsDone > 0) { requireAccount(uid, 'workout'); return; }
    setTyping(null);
    setSaveFailed(false);
    setFinishOpen(true);
  };

  const save = async (typedName: string) => {
    if (savingRef.current || !uid || !logId) return;
    savingRef.current = true;
    setSaving(true);
    const exs = exercises;
    const { at, seconds } = markFinished();
    const given = workoutName.trim() || typedName.trim();
    const name = given || `Workout – ${new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    const totalVolume = volumeOf(exs);
    try {
      // A record is measured from what you did before, so that has to be here first
      const earlier = before ?? (await fetchWorkoutLogsSince(uid, HISTORY_DAYS, { retry: false })).filter(w => w.id !== logId);
      const known = buildHistory(earlier);
      const lifts = exs.filter(e => e.sets.some(st => st.done)).map(e => {
        const records = recordsOf(e, pastOf(known, e.name));
        return {
          ex: e,
          record: topRecord(e, pastOf(known, e.name)),
          saved: {
            exercise_id: e.exId,
            name: e.name,
            muscle: e.muscle,
            ...(e.unilateral ? { unilateral: true } : {}),
            sets: e.sets
              .filter(st => st.done)
              .map(st => ({
                type: st.type,
                weight: st.weight,
                reps: st.reps,
                ...(e.unilateral ? { r_weight: st.rWeight ?? '', r_reps: st.rReps ?? '' } : {}),
                is_pr: records.has(st.id),
              })),
          },
        };
      });
      const log = {
        id: logId,
        user_id: uid,
        workout_name: name,
        duration: seconds,
        exercises: lifts.length,
        total_volume: totalVolume,
        sets_detail: lifts.map(l => l.saved),
        logged_at: new Date(at).toISOString(),
        ...(templateId ? { template_id: templateId } : {}),
      };
      await insertWorkoutLog(log);

      // The summary owns its snapshot. Back or reload here must not revive a saved draft.
      if (!lsid) setSummary({ log, name: given, lifts, seconds, totalVolume, done: setsDone, total: setsTotal });
      // Let go of the Link Up before anything here has to wait: the emptied workout must not go out as
      // your totals, and an app closed now must not take the next workout into it
      if (lsid) setActiveLinkUp(null);
      endWorkout(draftId);
      setFinishOpen(false);
      // Link Up: report in and claim the bonus XP. First, so closing the app here can't lose it
      if (lsid) await finishLinkUp(lsid, uid, liveStats(exs, bestByExercise(earlier))).catch(() => 0);
      if (templateId) {
        const updates = lifts.map(({ ex: e }) => {
          const best = numbersOf(e, bestSet(e)!);
          return { exerciseId: e.exId, prevWeight: best.weight, prevReps: best.reps };
        });
        // Next-time hints are a bonus: never fail the save over them
        await updateTemplateProgress(templateId, updates).catch(() => {});
      }
      haptic('success');

      // Link Up: show the group summary instead
      if (lsid) router.replace({ pathname: '/partner/summary', params: { id: lsid } });
    } catch {
      // The workout stays active (and on the phone), so nothing is lost
      haptic('warning');
      setSaveFailed(true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // ── Back: one step inside the workout; from the set itself you leave it running ─
  const handleBack = () => {
    if (exercises.length === 0) { leave(); return; }
    ask('Leave the workout running?', 'It keeps going and you can come back to it from Today.', [
      { text: 'Stay', style: 'cancel', isPreferred: true },
      { text: 'Leave', onPress: () => router.back() },
    ]);
  };
  const stepBack = typing ? () => setTyping(null) : (resting || view === 'lifts') && exercises.length > 0 ? () => setView('log') : null;
  const stepBackRef = useRef(stepBack);
  useEffect(() => { stepBackRef.current = stepBack; });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!stepBackRef.current) return false;
      stepBackRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const finishSummary = useCallback(() => router.back(), []);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  // ── What is on screen ──────────────────────────────────────────────────────
  const title = workoutName.trim() || 'New workout';
  const onBack = stepBack ?? handleBack;
  const inLinkUp = !!lsid && !!uid;
  const partner = (attached?: boolean) => inLinkUp && (
    <LinkUpBar
      live={live}
      myId={uid}
      setsDone={setsDone}
      lift={ex?.name}
      attached={attached}
      onHype={() => { postLinkUpEvent(lsid, uid, 'hype').catch(() => {}); }}
    />
  );
  useEffect(() => { cardShows.current = inLinkUp && !summary && !resting && !typing && (!ex || view !== 'lifts'); });
  const finishAction = { action: 'Finish', onAction: handleFinish, actionLabel: 'Finish and save workout' };

  let body;
  if (summary) {
    body = <WorkoutSummary data={summary} onDone={finishSummary} />;
  } else if (loadingTemplate || !isActive) {
    // The log has saved, but the partner summary is still pending
    body = <Screen>{(loadingTemplate || saving) && <LoadingState label={saving ? 'Finishing workout' : 'Loading your workout'} />}</Screen>;
  } else if (resting) {
    body = (
      <RestPage
        ex={resting.ex}
        set={resting.set}
        record={recordsOf(resting.ex, pastOf(history, resting.ex.name)).get(resting.set.id)}
        past={pastOf(history, resting.ex.name)}
        next={ex && set ? upNext(ex, ex.uid === resting.ex.uid) : null}
        title={title}
        onBack={() => setView('log')}
        onFinish={handleFinish}
      />
    );
  } else if (!ex) {
    body = (
      <Screen>
        <WorkoutHead title={title} onBack={onBack} action="End" onAction={handleFinish} actionLabel="End workout" />
        {inLinkUp && <View style={s.partner}>{partner()}</View>}
        <View style={s.fill}>
          <FirstLift
            workouts={progressData?.workouts ?? []}
            history={history}
            now={startedAt ?? 0}
            onGroup={openPicker}
            onAdd={lift => { addExercise(lift, setsLikeLastTime(pastOf(history, lift.name))); setView('log'); }}
            onInfo={id => openInfo(id, 0)}
          />
        </View>
        <View style={[s.dock, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}>
          <Button label="Add a lift" icon="add" haptic="select" onPress={() => openPicker()} />
        </View>
      </Screen>
    );
  } else {
    const index = focus!.index;
    const allDone = setsDone === setsTotal;
    const listing = view === 'lifts';
    const main = set
      ? { label: `Log set ${index + 1}`, onPress: logSet }
      : following
        ? { label: 'Next lift', onPress: () => goTo(following.uid) }
        : { label: 'Finish workout', onPress: handleFinish };
    const card = set && (
      <NowCard
        ex={ex}
        index={index}
        last={lastTime(ex, index, past)}
        suggested={suggested}
        side={side}
        onSide={next => { haptic('select'); setSide(next); setTyping(t => t && { ...t, over: true }); }}
        typing={typing?.field ?? null}
        cleared={!!typing && !typing.over && valueOf(ex, set, typing.field, side, suggested).typed === ''}
        onChange={changes => updateSet(ex.uid, set.id, changes)}
        onType={type}
        onTitle={() => openSet(ex.uid, set.id)}
        onRirHelp={() => setRirOpen(true)}
      />
    );
    body = (
      <Screen>
        <WorkoutHead title={title} onBack={onBack} backLabel={stepBack ? 'Back to your set' : undefined} onRest={() => { setTyping(null); setView('rest'); }} {...finishAction} />
        <WorkoutProgress done={setsDone} total={setsTotal} lifts={exercises.length} onPress={listing ? undefined : () => { setTyping(null); setView('lifts'); }} />

        {listing ? (
          <>
            <View style={s.fill}>
              <LiftList
                exercises={exercises}
                current={ex.uid}
                history={history}
                onPick={goTo}
                onOptions={openLift}
                onAdd={() => openPicker()}
                onRename={() => setNaming(n => ({ open: true, key: n.key + 1 }))}
              />
            </View>
            <View style={[s.dock, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}>
              <Button
                label={set ? `Back to set ${Math.min(setsDone + 1, setsTotal)}` : allDone ? 'Finish workout' : 'Back to your lift'}
                haptic="select"
                onPress={set || !allDone ? () => setView('log') : handleFinish}
              />
            </View>
          </>
        ) : typing && set ? (
          <>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={s.fill} contentContainerStyle={s.typing}>
              {card}
              {/* The empty part of the screen closes the keypad */}
              <Pressable onPress={() => setTyping(null)} accessibilityLabel="Close the number pad" accessibilityRole="button" style={{ flexGrow: 1, minHeight: 24 }} />
            </ScrollView>
            <Keypad onKey={onKey} point={typing.field === 'weight'}>
              <Button label={main.label} haptic={null} onPress={main.onPress} />
            </Keypad>
          </>
        ) : (
          <>
            <ScrollView
              ref={scroller}
              showsVerticalScrollIndicator={false}
              style={s.fill}
              contentContainerStyle={s.stack}
              onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
            >
              {partner(true)}
              <View style={[s.stage, inLinkUp && s.underPartner]}>
                <LiftStage
                  key={ex.uid}
                  ex={ex}
                  best={bestBefore(ex, past)}
                  records={recordsOf(ex, past)}
                  short={inLinkUp}
                  onOptions={() => openLift(ex.uid)}
                  onSet={x => openSet(ex.uid, x.id)}
                />
              </View>
              <View style={{ zIndex: 2, marginTop: ex.sets.some(x => x.done) || inLinkUp ? -2 : -12 }}>
                {card ?? (
                  <AllDone
                    title={allDone ? 'That is all of it' : `${ex.sets.length === 1 ? 'Set' : 'Sets'} done`}
                    line={allDone ? `${plural(setsDone, 'set')} in ${plural(exercises.length, 'lift')}. Finish, or keep going.` : 'Go on to the next lift, or do one more.'}
                    onSet={() => { setPicked(ex.uid); addSet(ex.uid); }}
                    onAdd={() => openPicker()}
                  />
                )}
              </View>
              {(set || following) && !inLinkUp && (
                <PressableScale
                  onPress={() => (following ? setView('lifts') : openPicker())}
                  haptic="select"
                  accessibilityLabel={following ? `Next: ${following.name}` : 'This is your last lift. Add another'}
                  accessibilityHint={following ? 'Opens the list of lifts' : undefined}
                  style={s.next}
                >
                  {following
                    ? <NextLine next={upNext(following)} />
                    : <Txt variant="sub" tone="soft">Last lift. <Txt variant="subStrong">Add another</Txt></Txt>}
                </PressableScale>
              )}
            </ScrollView>
            <View style={[s.dock, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}>
              <Button label={main.label} haptic={null} onPress={main.onPress} />
            </View>
          </>
        )}
      </Screen>
    );
  }

  return (
    <View style={s.fill}>
      <Stack.Screen options={{ gestureEnabled: !summary }} />
      {body}

      {!summary && partnerToast && (
        <View pointerEvents="box-none" style={[s.toasts, { top: insets.top + space.sm }]}>
          <PartnerToast key={partnerToast.id} event={partnerToast} card={live.cards.get(partnerToast.user_id)} onDone={clearPartner} />
        </View>
      )}

      <FinishSheet
        visible={finishOpen}
        onClose={() => setFinishOpen(false)}
        done={summary?.done ?? (saving && !isActive ? 1 : setsDone)}
        total={summary?.total ?? (saving && !isActive ? 1 : setsTotal)}
        saving={saving}
        failed={saveFailed && !saving}
        askName={!workoutName.trim() && !summary}
        onSave={name => { void save(name); }}
        onEnd={() => { setFinishOpen(false); setTimeout(leave, SHEET_CLOSE_MS); }}
      />
      {sheetSet && (
        <SetSheet
          visible={setSheetOpen}
          onClose={() => setSetSheetOpen(false)}
          setNumber={sheetSet.index + 1}
          exerciseName={sheetSet.lift.name}
          current={sheetSet.set.type}
          done={sheetSet.set.done}
          onlySet={sheetSet.lift.sets.length === 1}
          onSelectType={t => { changeSetType(sheetSet.lift.uid, sheetSet.set.id, t); setSetSheetOpen(false); }}
          onEdit={() => {
            setSetSheetOpen(false);
            updateSet(sheetSet.lift.uid, sheetSet.set.id, { done: false, doneAt: null });
            setPicked(sheetSet.lift.uid);
          }}
          onDelete={deleteFromSheet}
        />
      )}
      {sheetLift && (
        <ExerciseSheet
          visible={liftSheetOpen}
          onClose={() => setLiftSheetOpen(false)}
          name={sheetLift.name}
          setCount={sheetLift.sets.length}
          unilateral={!!sheetLift.unilateral}
          onAddSet={() => { haptic('light'); addSet(sheetLift.uid); setLiftSheetOpen(false); }}
          onInfo={hasDetailPage(sheetLift.exId) ? () => openInfo(sheetLift.exId, SHEET_CLOSE_MS) : undefined}
          onToggleUnilateral={() => toggleUnilateral(sheetLift.uid)}
          onRemove={removeFromSheet}
        />
      )}
      <RirSheet visible={rirOpen} onClose={() => setRirOpen(false)} />
      <NameSheet
        key={naming.key}
        visible={naming.open}
        initial={workoutName}
        onClose={() => setNaming(n => ({ ...n, open: false }))}
        onSave={name => { setWorkoutName(name); setNaming(n => ({ ...n, open: false })); }}
      />
      {prompt}
    </View>
  );
}

/** The last value that was there, for a sheet that is still sliding away. `value` has to be the same object until it changes. */
function useKept<T>(value: T | null): T | null {
  const [kept, setKept] = useState(value);
  if (value !== null && value !== kept) setKept(value);
  return value ?? kept;
}

const useStyles = makeStyles(c => ({
  fill: { flex: 1 },
  stack: { flexGrow: 1, paddingHorizontal: layout.dockPad },
  stage: { flexGrow: 1 },
  underPartner: { zIndex: 1, marginTop: -CARD_OVERLAP },
  partner: { paddingHorizontal: layout.dockPad, paddingBottom: space.md },
  typing: { flexGrow: 1, paddingHorizontal: layout.dockPad },
  next: {
    marginTop: -12, marginHorizontal: 10, paddingTop: 22, paddingHorizontal: 16, paddingBottom: 12, minHeight: 56,
    borderBottomLeftRadius: 22, borderBottomRightRadius: 22, backgroundColor: c.panel, borderWidth: 1, borderTopWidth: 0, borderColor: '#222227',
  },
  allDone: {
    borderRadius: 26, backgroundColor: '#16161A', padding: 16,
    boxShadow: '0px -14px 26px -6px rgba(0,0,0,0.85), inset 0px 1.5px 0px rgba(255,255,255,0.22), inset 0px 0px 0px 1px rgba(255,255,255,0.08)',
  },
  dock: { paddingTop: 14, paddingHorizontal: layout.dockPad, backgroundColor: c.bg },
  toasts: { position: 'absolute', left: layout.screenPad, right: layout.screenPad, gap: space.sm },
}));
