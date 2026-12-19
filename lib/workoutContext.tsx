/**
 * workoutContext.tsx — Global workout state that persists across navigation.
 *
 * - The timer is based on a start timestamp, so it stays accurate while the
 *   phone is locked or the app is in the background.
 * - The active workout is saved to the device, so it survives the app being
 *   closed or killed mid-session.
 * - The ticking clock lives in its own context (`useWorkoutSeconds`) so only
 *   the components that display time re-render every second.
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
  setCount?:  number;  // how many WS sets to pre-create (default 1)
  unilateral?: boolean; // remembered L/R choice; falls back to name detection
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'redy_active_workout';

const uniqueId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export function mkSet(type: SetType = 'WS', prev?: WorkSet): WorkSet {
  return {
    id:     uniqueId(),
    type,
    weight: prev?.weight ?? '',
    reps:   prev?.reps   ?? '',
    rWeight: prev?.rWeight ?? '',
    rReps:   prev?.rReps   ?? '',
    rir:    prev?.rir    ?? 3,
    done:   false,
    doneAt: null,
  };
}

const elapsedSince = (startedAt: number | null) =>
  startedAt ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0;

interface PersistedWorkout {
  draftId:     string;
  startedAt:   number;
  exercises:   WorkoutExercise[];
  workoutName: string;
  templateId:  string | null;
}

// ─── Context shape ─────────────────────────────────────────────────────────────

interface WorkoutCtx {
  draftId:        string;
  isActive:       boolean;
  startedAt:      number | null;
  exercises:      WorkoutExercise[];
  workoutName:    string;
  templateId:     string | null;
  /** Seconds elapsed right now (not reactive — use useWorkoutSeconds() to display). */
  getElapsed:     () => number;
  startWorkout:   () => void;
  loadTemplate:   (exs: TemplateRef[], name: string, tplId: string | null) => void;
  endWorkout:     (expectedDraftId?: string) => void;
  /**
   * Runs `proceed` right away if no workout is in progress. Otherwise asks the
   * user whether to resume the current workout or discard it and start fresh.
   */
  confirmStartNew: (proceed: () => void, beforeResume?: () => void) => void;
  setWorkoutName: (name: string) => void;
  addExercise:    (ex: { id: string; name: string; muscle: string }) => void;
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
  const [,            setTick]        = useState(0);
  const [hydrated,    setHydrated]    = useState(false);

  const isActive = startedAt !== null;

  // ── Restore an in-progress workout saved on the device ───────────────────
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then(raw => {
        if (!raw) return;
        const saved = JSON.parse(raw) as PersistedWorkout;
        if (!saved?.startedAt) return;
        setDraftId(saved.draftId ?? uniqueId());
        setExercises(saved.exercises ?? []);
        setWorkoutName(saved.workoutName ?? '');
        setTemplateId(saved.templateId ?? null);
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
    const data: PersistedWorkout = { draftId, startedAt, exercises, workoutName, templateId };
    const save = () => { AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {}); };
    if (Platform.OS === 'web') { save(); return; }
    const t = setTimeout(save, 400);
    return () => clearTimeout(t);
  }, [hydrated, draftId, startedAt, exercises, workoutName, templateId]);

  // ── Clock — recomputed from the start time, so it never drifts ──────────
  useEffect(() => {
    if (startedAt === null) return;
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  const seconds = elapsedSince(startedAt);

  // Ref so stable callbacks can read the latest values
  const stateRef = useRef({ draftId, isActive, exercises, startedAt });
  useEffect(() => {
    stateRef.current = { draftId, isActive, exercises, startedAt };
  }, [draftId, isActive, exercises, startedAt]);

  const getElapsed = useCallback(() => elapsedSince(stateRef.current.startedAt), []);

  const reset = useCallback((name: string, tplId: string | null, exs: WorkoutExercise[]) => {
    setDraftId(uniqueId());
    setExercises(exs);
    setWorkoutName(name);
    setTemplateId(tplId);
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
        sets:       Array.from({ length: ref.setCount ?? 1 }, () => mkSet('WS')),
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
    (ex: { id: string; name: string; muscle: string }) => {
      setExercises(prev => [
        ...prev,
        {
          uid:        `${ex.id}-${uniqueId()}`,
          exId:       ex.id,
          name:       ex.name,
          muscle:     ex.muscle,
          sets:       [mkSet('WS')],
          prevWeight: '',
          prevReps:   '',
          unilateral: isUnilateralName(ex.name),
        },
      ]);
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
    setExercises(prev => prev.map(ex => {
      if (ex.uid !== exerciseUid) return ex;
      return {
        ...ex,
        sets: ex.sets.map(s => {
          if (s.id !== setId) return s;
          // One-sided sets: a blank right side copies the left (same dumbbell / reps)
          const right = ex.unilateral
            ? { rWeight: s.rWeight || s.weight, rReps: s.rReps || s.reps }
            : {};
          return { ...s, ...right, done: true, doneAt: now };
        }),
      };
    }));
  }, []);

  const toggleUnilateral = useCallback((exerciseUid: string) => {
    setExercises(prev => prev.map(ex =>
      ex.uid !== exerciseUid ? ex : { ...ex, unilateral: !ex.unilateral }));
  }, []);

  const addSet = useCallback((exerciseUid: string) => {
    setExercises(mapSets(exerciseUid, sets => {
      const last = sets[sets.length - 1];
      return [...sets, mkSet(last?.type ?? 'WS', last)];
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
    draftId, isActive, startedAt, exercises, workoutName, templateId, getElapsed,
    startWorkout, loadTemplate, endWorkout, confirmStartNew, setWorkoutName,
    addExercise, removeExercise,
    updateSet, deleteSet, completeSet, addSet, changeSetType, toggleUnilateral,
  }), [
    draftId, isActive, startedAt, exercises, workoutName, templateId, getElapsed,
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
