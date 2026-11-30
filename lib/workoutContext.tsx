/**
 * workoutContext.tsx — Global workout state that persists across navigation.
 * The timer keeps running even when the user navigates away from the workout screen.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

// ─── Exported types ────────────────────────────────────────────────────────────

export type SetType = 'W' | 'A' | 'WS' | 'DS' | 'BO';

export interface WorkSet {
  id:     string;
  type:   SetType;
  weight: string;
  reps:   string;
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
}

export interface TemplateRef {
  exId:       string;
  name:       string;
  muscle:     string;
  prevWeight: string;
  prevReps:   string;
  setCount?:  number;  // how many WS sets to pre-create (default 1)
}

// ─── Helper ────────────────────────────────────────────────────────────────────

export function mkSet(type: SetType = 'WS', prev?: WorkSet): WorkSet {
  return {
    id:     `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    weight: prev?.weight ?? '',
    reps:   prev?.reps   ?? '',
    rir:    prev?.rir    ?? 3,
    done:   false,
    doneAt: null,
  };
}

// ─── Context shape ─────────────────────────────────────────────────────────────

interface WorkoutCtx {
  isActive:       boolean;
  seconds:        number;
  exercises:      WorkoutExercise[];
  workoutName:    string;
  templateId:     string | null;
  startWorkout:   () => void;
  loadTemplate:   (exs: TemplateRef[], name: string, tplId: string | null) => void;
  endWorkout:     () => void;
  setWorkoutName: (name: string) => void;
  addExercise:    (ex: { id: string; name: string; muscle: string }) => void;
  removeExercise: (uid: string) => void;
  updateSet:      (exerciseUid: string, setId: string, changes: Partial<WorkSet>) => void;
  deleteSet:      (exerciseUid: string, setId: string) => void;
  completeSet:    (exerciseUid: string, setId: string) => void;
  addSet:         (exerciseUid: string) => void;
  changeSetType:  (exerciseUid: string, setId: string, type: SetType) => void;
}

// ─── Provider ──────────────────────────────────────────────────────────────────

const WorkoutContext = createContext<WorkoutCtx | null>(null);

export function WorkoutProvider({ children }: { children: React.ReactNode }) {
  const [isActive,    setIsActive]    = useState(false);
  const [seconds,     setSeconds]     = useState(0);
  const [exercises,   setExercises]   = useState<WorkoutExercise[]>([]);
  const [workoutName, setWorkoutName] = useState('');
  const [templateId,  setTemplateId]  = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => {
    if (isActive) {
      timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [isActive]);

  const startWorkout = useCallback(() => {
    setExercises([]);
    setSeconds(0);
    setWorkoutName('');
    setTemplateId(null);
    setIsActive(true);
  }, []);

  const loadTemplate = useCallback(
    (exs: TemplateRef[], name: string, tplId: string | null) => {
      setExercises(
        exs.map(ref => ({
          uid:        `${ref.exId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          exId:       ref.exId,
          name:       ref.name,
          muscle:     ref.muscle,
          sets:       Array.from({ length: ref.setCount ?? 1 }, () => mkSet('WS')),
          prevWeight: ref.prevWeight,
          prevReps:   ref.prevReps,
        })),
      );
      setSeconds(0);
      setWorkoutName(name);
      setTemplateId(tplId);
      setIsActive(true);
    },
    [],
  );

  const endWorkout = useCallback(() => {
    clearInterval(timerRef.current);
    setIsActive(false);
    setExercises([]);
    setSeconds(0);
    setWorkoutName('');
    setTemplateId(null);
  }, []);

  const addExercise = useCallback(
    (ex: { id: string; name: string; muscle: string }) => {
      setExercises(prev => [
        ...prev,
        {
          uid:        `${ex.id}-${Date.now()}`,
          exId:       ex.id,
          name:       ex.name,
          muscle:     ex.muscle,
          sets:       [mkSet('WS')],
          prevWeight: '',
          prevReps:   '',
        },
      ]);
    },
    [],
  );

  const removeExercise = useCallback((uid: string) => {
    setExercises(prev => prev.filter(e => e.uid !== uid));
  }, []);

  const updateSet = useCallback(
    (exerciseUid: string, setId: string, changes: Partial<WorkSet>) => {
      setExercises(prev =>
        prev.map(ex =>
          ex.uid !== exerciseUid ? ex : {
            ...ex,
            sets: ex.sets.map(s => s.id === setId ? { ...s, ...changes } : s),
          },
        ),
      );
    },
    [],
  );

  const deleteSet = useCallback((exerciseUid: string, setId: string) => {
    setExercises(prev =>
      prev
        .map(ex =>
          ex.uid !== exerciseUid
            ? ex
            : { ...ex, sets: ex.sets.filter(s => s.id !== setId) },
        )
        .filter(ex => ex.sets.length > 0),
    );
  }, []);

  const completeSet = useCallback((exerciseUid: string, setId: string) => {
    const now = Date.now();
    setExercises(prev =>
      prev.map(ex =>
        ex.uid !== exerciseUid ? ex : {
          ...ex,
          sets: ex.sets.map(s =>
            s.id === setId ? { ...s, done: true, doneAt: now } : s,
          ),
        },
      ),
    );
  }, []);

  const addSet = useCallback((exerciseUid: string) => {
    setExercises(prev =>
      prev.map(ex => {
        if (ex.uid !== exerciseUid) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return { ...ex, sets: [...ex.sets, mkSet(last?.type ?? 'WS', last)] };
      }),
    );
  }, []);

  const changeSetType = useCallback(
    (exerciseUid: string, setId: string, type: SetType) => {
      setExercises(prev =>
        prev.map(ex =>
          ex.uid !== exerciseUid ? ex : {
            ...ex,
            sets: ex.sets.map(s => s.id === setId ? { ...s, type } : s),
          },
        ),
      );
    },
    [],
  );

  return (
    <WorkoutContext.Provider value={{
      isActive, seconds, exercises, workoutName, templateId,
      startWorkout, loadTemplate, endWorkout, setWorkoutName,
      addExercise, removeExercise,
      updateSet, deleteSet, completeSet, addSet, changeSetType,
    }}>
      {children}
    </WorkoutContext.Provider>
  );
}

// ─── Hook ──────────────────────────────────────────────────────────────────────

export function useWorkout(): WorkoutCtx {
  const ctx = useContext(WorkoutContext);
  if (!ctx) throw new Error('useWorkout must be used within WorkoutProvider');
  return ctx;
}
