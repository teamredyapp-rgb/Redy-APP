/**
 * workoutContext.tsx — Global workout state that persists across navigation.
 *
 * - The timer is based on a start timestamp, so it stays accurate while the
 *   phone is locked or the app is in the background.
 * - The active workout is saved to the device, so it survives the app being
 *   closed or killed mid-session.
 * - The ticking clock lives in its own context (`useWorkoutSeconds`) so only
 *   the components that display time re-render every second.
 * - Logging a set starts the rest timer. Like the workout itself it is a start time
 *   and a length, so it is right again the moment the app is.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { useWorkoutPrompt } from '@/components/workout/useWorkoutPrompt';
import { haptic } from '@/theme';
import { isUnilateralName } from './sets';

// ─── Exported types ────────────────────────────────────────────────────────────

export type SetType = 'W' | 'A' | 'WS' | 'DS' | 'BO';

export interface WorkSet {
  id:     string;
  type:   SetType;
  weight: string;   // left side when the exercise is unilateral
  reps:   string;
  rWeight?: string; // right side (unilateral only)
  rReps?:   string;
  rir:    number;
  done:   boolean;
  doneAt: number | null;
}

export interface WorkoutExercise {
  uid:        string;
  exId:       string;
  name:       string;
  muscle:     string;
  sets:       WorkSet[];
  prevWeight: string;  // template reference — empty string if no prior data
  prevReps:   string;
  unilateral?: boolean; // log left and right sides separately
}

export interface TemplateRef {
  exId:       string;
  name:       string;
  muscle:     string;
  prevWeight: string;
  prevReps:   string;
  setCount?:  number;  // sets to do
  setTypes?:  readonly SetType[]; // warm-up, drop set and so on; working sets when left out
  unilateral?: boolean; // remembered L/R choice; falls back to name detection
}

export type SetsToDo = Pick<TemplateRef, 'setCount' | 'setTypes'>;

// ─── Helpers ───────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'redy_active_workout';
/** How long you rest, as you last set it. */
const REST_KEY = 'redy_rest_seconds';
const REST_DEFAULT = 150;
const REST_MAX = 15 * 60;
/** A rest that ran out while the app was closed ends quietly. */
const REST_LATE_MS = 3000;
/** Sets a lift gets when nothing says how many you do. */
const SETS_DEFAULT = 3;

export interface Rest { from: number; seconds: number }

const uniqueId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/** Empty on purpose: the logger suggests the numbers, and logging the set takes them. */
const mkSet = (type: SetType): WorkSet =>
  ({ id: uniqueId(), type, weight: '', reps: '', rWeight: '', rReps: '', rir: 3, done: false, doneAt: null });

const mkSets = (count: number, types: readonly SetType[] = []): WorkSet[] =>
  Array.from({ length: Math.max(1, count) }, (_, i) => mkSet(types[i] ?? 'WS'));

const elapsedSince = (startedAt: number | null) =>
  startedAt ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0;

interface PersistedWorkout {
  draftId:     string;
  startedAt:   number;
  exercises:   WorkoutExercise[];
  workoutName: string;
  templateId:  string | null;
  rest?:       Rest | null;
  tried?:      Tried | null;
}

/** The first time you tried to save it, and how many sets were done by then. */
interface Tried { at: number; sets: number }

// ─── Context shape ─────────────────────────────────────────────────────────────

interface WorkoutCtx {
  draftId:        string;
  isActive:       boolean;
  startedAt:      number | null;
  exercises:      WorkoutExercise[];
  workoutName:    string;
  templateId:     string | null;
  /** The rest you are in, or null. */
  rest:           Rest | null;
  /** Longer or shorter, for this rest and the ones after it. */
  changeRest:     (bySeconds: number) => void;
  skipRest:       () => void;
  /**
   * Call when saving: when you finished, and how long it took. That is now, or the first
   * time you tried to save it, unless you did more sets after that.
   */
  markFinished:   () => { at: number; seconds: number };
  startWorkout:   () => void;
  loadTemplate:   (exs: TemplateRef[], name: string, tplId: string | null) => void;
  endWorkout:     (expectedDraftId?: string) => void;
  /**
   * Runs `proceed` right away if no workout is in progress. Otherwise asks the
   * user whether to resume the current workout or discard it and start fresh.
   */
  confirmStartNew: (proceed: () => void, beforeResume?: () => void) => void;
  setWorkoutName: (name: string) => void;
  /** Adds a lift with this many sets to do, and returns its uid. */
  addExercise:    (ex: { id: string; name: string; muscle: string }, sets?: SetsToDo) => string;
  /** Remove immediately and return an undo that restores just the removed item. */
  removeExercise: (uid: string) => () => void;
  updateSet:      (exerciseUid: string, setId: string, changes: Partial<WorkSet>) => void;
  deleteSet:      (exerciseUid: string, setId: string) => () => void;
  completeSet:    (exerciseUid: string, setId: string) => void;
  addSet:         (exerciseUid: string) => void;
  toggleUnilateral: (exerciseUid: string) => void;
  changeSetType:  (exerciseUid: string, setId: string, type: SetType) => void;
}

// ─── Provider ──────────────────────────────────────────────────────────────────

const WorkoutContext = createContext<WorkoutCtx | null>(null);
const SecondsContext = createContext(0);

export function WorkoutProvider({ children }: { children: React.ReactNode }) {
  const { ask, prompt } = useWorkoutPrompt();
  const [draftId,     setDraftId]     = useState('');
  const [startedAt,   setStartedAt]   = useState<number | null>(null);
  const [exercises,   setExercises]   = useState<WorkoutExercise[]>([]);
  const [workoutName, setWorkoutName] = useState('');
  const [templateId,  setTemplateId]  = useState<string | null>(null);
  const [rest,        setRest]        = useState<Rest | null>(null);
  const [restSeconds, setRestSeconds] = useState(REST_DEFAULT);
  const [tried,       setTried]       = useState<Tried | null>(null);
  const [,            setTick]        = useState(0);
  const [hydrated,    setHydrated]    = useState(false);

  const isActive = startedAt !== null;

  // ── Restore an in-progress workout saved on the device ───────────────────
  useEffect(() => {
    AsyncStorage.getItem(REST_KEY)
      .then(raw => { const seconds = Number(raw); if (seconds > 0) setRestSeconds(Math.min(seconds, REST_MAX)); })
      .catch(() => {});
    AsyncStorage.getItem(STORAGE_KEY)
      .then(raw => {
        if (!raw) return;
        const saved = JSON.parse(raw) as PersistedWorkout;
        if (!saved?.startedAt) return;
        setDraftId(saved.draftId ?? uniqueId());
        setExercises(saved.exercises ?? []);
        setWorkoutName(saved.workoutName ?? '');
        setTemplateId(saved.templateId ?? null);
        setRest(saved.rest ?? null);
        setTried(saved.tried ?? null);
        setStartedAt(saved.startedAt);
      })
      .catch(() => {})
      .finally(() => setHydrated(true));
  }, []);

  // Web storage is synchronous. A reload can drop a delayed write or removal.
  useEffect(() => {
    if (!hydrated) return;
    if (startedAt === null) {
      AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
      return;
    }
    const data: PersistedWorkout = { draftId, startedAt, exercises, workoutName, templateId, rest, tried };
    const save = () => { AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {}); };
    if (Platform.OS === 'web') { save(); return; }
    const t = setTimeout(save, 400);
    return () => clearTimeout(t);
  }, [hydrated, draftId, startedAt, exercises, workoutName, templateId, rest, tried]);

  // ── Rest over: say so, wherever in the app you are ───────────────────────
  useEffect(() => {
    if (!rest) return;
    const end = rest.from + rest.seconds * 1000;
    const t = setTimeout(() => {
      if (Date.now() - end < REST_LATE_MS) haptic('success');
      setRest(null);
    }, Math.max(0, end - Date.now()));
    return () => clearTimeout(t);
  }, [rest]);

  const skipRest = useCallback(() => setRest(null), []);
  const changeRest = useCallback((by: number) => {
    const next = Math.min(REST_MAX, Math.max(15, restSeconds + by));
    setRestSeconds(next);
    AsyncStorage.setItem(REST_KEY, String(next)).catch(() => {});
    setRest(r => r && { ...r, seconds: Math.max(0, r.seconds + by) });
  }, [restSeconds]);

  // ── Clock — recomputed from the start time, so it never drifts ──────────
  useEffect(() => {
    if (startedAt === null) return;
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  const seconds = elapsedSince(startedAt);

  // Ref so stable callbacks can read the latest values
  const stateRef = useRef({ draftId, isActive, exercises, startedAt, restSeconds, tried });
  useEffect(() => {
    stateRef.current = { draftId, isActive, exercises, startedAt, restSeconds, tried };
  }, [draftId, isActive, exercises, startedAt, restSeconds, tried]);

  const markFinished = useCallback(() => {
    const { exercises: exs, startedAt: from, tried: first } = stateRef.current;
    const sets = exs.reduce((n, ex) => n + ex.sets.filter(s => s.done).length, 0);
    const at = first && sets <= first.sets ? first.at : Date.now();
    setTried({ at, sets });
    return { at, seconds: Math.max(0, Math.floor((at - (from ?? at)) / 1000)) };
  }, []);

  const reset = useCallback((name: string, tplId: string | null, exs: WorkoutExercise[]) => {
    setDraftId(uniqueId());
    setExercises(exs);
    setWorkoutName(name);
    setTemplateId(tplId);
    setRest(null);
    setTried(null);
    setStartedAt(Date.now());
  }, []);

  const startWorkout = useCallback(() => reset('', null, []), [reset]);

  const loadTemplate = useCallback(
    (exs: TemplateRef[], name: string, tplId: string | null) => {
      reset(name, tplId, exs.map(ref => ({
        uid:        `${ref.exId}-${uniqueId()}`,
        exId:       ref.exId,
        name:       ref.name,
        muscle:     ref.muscle,
        sets:       mkSets(ref.setCount ?? SETS_DEFAULT, ref.setTypes),
        prevWeight: ref.prevWeight,
        prevReps:   ref.prevReps,
        unilateral: ref.unilateral ?? isUnilateralName(ref.name),
      })));
    },
    [reset],
  );

  const endWorkout = useCallback((expectedDraftId?: string) => {
    // A slow save must never clear a different workout opened in the meantime.
    if (expectedDraftId && stateRef.current.draftId !== expectedDraftId) return;
    setDraftId('');
    setStartedAt(null);
    setExercises([]);
    setWorkoutName('');
    setTemplateId(null);
    setRest(null);
    setTried(null);
  }, []);

  const confirmStartNew = useCallback((proceed: () => void, beforeResume?: () => void) => {
    const { isActive: active, exercises: exs } = stateRef.current;
    if (!active || exs.length === 0) { proceed(); return; }
    ask(
      'Workout in progress',
      'You already have a workout running. Starting a new one will discard it.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Resume Current',
          onPress: () => { beforeResume?.(); router.push('/workout'); },
        },
        { text: 'Discard & Start New', style: 'destructive', onPress: proceed },
      ],
    );
  }, [ask]);

  const addExercise = useCallback(
    (ex: { id: string; name: string; muscle: string }, sets?: SetsToDo) => {
      const uid = `${ex.id}-${uniqueId()}`;
      setExercises(prev => [
        ...prev,
        {
          uid,
          exId:       ex.id,
          name:       ex.name,
          muscle:     ex.muscle,
          sets:       mkSets(sets?.setCount ?? SETS_DEFAULT, sets?.setTypes),
          prevWeight: '',
          prevReps:   '',
          unilateral: isUnilateralName(ex.name),
        },
      ]);
      return uid;
    },
    [],
  );

  const removeExercise = useCallback((uid: string) => {
    const { exercises, draftId } = stateRef.current;
    const index = exercises.findIndex(ex => ex.uid === uid);
    const removed = exercises[index];
    if (!removed) return () => {};
    setExercises(prev => prev.filter(e => e.uid !== uid));
    return () => {
      if (stateRef.current.draftId !== draftId) return;
      setExercises(prev => [...prev.slice(0, index), removed, ...prev.slice(index)]);
    };
  }, []);

  const mapSets = (exerciseUid: string, fn: (sets: WorkSet[]) => WorkSet[]) =>
    (prev: WorkoutExercise[]) =>
      prev.map(ex => ex.uid !== exerciseUid ? ex : { ...ex, sets: fn(ex.sets) });

  const updateSet = useCallback(
    (exerciseUid: string, setId: string, changes: Partial<WorkSet>) => {
      setExercises(mapSets(exerciseUid, sets =>
        sets.map(s => s.id === setId ? { ...s, ...changes } : s)));
    },
    [],
  );

  const deleteSet = useCallback((exerciseUid: string, setId: string) => {
    const ex = stateRef.current.exercises.find(e => e.uid === exerciseUid);
    if (!ex) return () => {};
    const index = ex.sets.findIndex(s => s.id === setId);
    const removed = ex.sets[index];
    if (!removed) return () => {};
    if (ex.sets.length === 1) return removeExercise(exerciseUid);
    setExercises(mapSets(exerciseUid, sets => sets.filter(s => s.id !== setId)));
    return () => {
      setExercises(mapSets(exerciseUid, sets => [...sets.slice(0, index), removed, ...sets.slice(index)]));
    };
  }, [removeExercise]);

  const completeSet = useCallback((exerciseUid: string, setId: string) => {
    const now = Date.now();
    setExercises(mapSets(exerciseUid, sets =>
      sets.map(s => s.id === setId ? { ...s, done: true, doneAt: now } : s)));
    setRest({ from: now, seconds: stateRef.current.restSeconds });
  }, []);

  const toggleUnilateral = useCallback((exerciseUid: string) => {
    setExercises(prev => prev.map(ex =>
      ex.uid !== exerciseUid ? ex : { ...ex, unilateral: !ex.unilateral }));
  }, []);

  const addSet = useCallback((exerciseUid: string) => {
    setExercises(mapSets(exerciseUid, sets => {
      const last = sets[sets.length - 1];
      return [...sets, mkSet(last?.type ?? 'WS')];
    }));
  }, []);

  const changeSetType = useCallback(
    (exerciseUid: string, setId: string, type: SetType) => {
      setExercises(mapSets(exerciseUid, sets =>
        sets.map(s => s.id === setId ? { ...s, type } : s)));
    },
    [],
  );

  const value = useMemo<WorkoutCtx>(() => ({
    draftId, isActive, startedAt, exercises, workoutName, templateId, markFinished, rest, changeRest, skipRest,
    startWorkout, loadTemplate, endWorkout, confirmStartNew, setWorkoutName,
    addExercise, removeExercise,
    updateSet, deleteSet, completeSet, addSet, changeSetType, toggleUnilateral,
  }), [
    draftId, isActive, startedAt, exercises, workoutName, templateId, markFinished, rest, changeRest, skipRest,
    startWorkout, loadTemplate, endWorkout, confirmStartNew,
    addExercise, removeExercise, updateSet, deleteSet, completeSet, addSet, changeSetType,
    toggleUnilateral,
  ]);

  return (
    <WorkoutContext.Provider value={value}>
      <SecondsContext.Provider value={seconds}>
        {children}
        {prompt}
      </SecondsContext.Provider>
    </WorkoutContext.Provider>
  );
}

// ─── Hooks ─────────────────────────────────────────────────────────────────────

export function useWorkout(): WorkoutCtx {
  const ctx = useContext(WorkoutContext);
  if (!ctx) throw new Error('useWorkout must be used within WorkoutProvider');
  return ctx;
}

/** Elapsed workout seconds. Only components that call this re-render each tick. */
export function useWorkoutSeconds(): number {
  return useContext(SecondsContext);
}
