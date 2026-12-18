/**
 * One panel per exercise: name and last session's numbers, then its sets as
 * stops on a rail (no inner cards), ending in "Add set". Less frequent actions
 * (left/right, remove) sit behind the options button, away from the done checks.
 */

import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { View } from 'react-native';

import { IconButton, PressableScale, Txt } from '@/components/ui';
import type { WorkSet, WorkoutExercise } from '@/lib/workoutContext';
import { makeStyles, radius, space, useTheme } from '@/theme';
import { ghostFor, refBest, type Ghost } from './format';
import { COL_GAP, SET_W } from './layout';
import { SetRow } from './SetRow';
import type { RowRef } from './useKeyboardReveal';

function lastTime(ex: WorkoutExercise): string | null {
  if (ex.prevWeight && ex.prevReps) return `Last time ${ex.prevWeight} lbs × ${ex.prevReps}`;
  if (ex.prevWeight) return `Last time ${ex.prevWeight} lbs`;
  if (ex.prevReps) return `Last time ${ex.prevReps} reps`;
  return null;
}

export interface ExercisePanelActions {
  onChangeSet: (exUid: string, setId: string, changes: Partial<WorkSet>) => void;
  /** Returns false when the set has nothing to log yet. */
  onCompleteSet: (ex: WorkoutExercise, set: WorkSet, ghost: Ghost) => boolean;
  onOpenSet: (exUid: string, setId: string) => void;
  onOpenExercise: (exUid: string) => void;
  onAddSet: (exUid: string) => void;
  onRirHelp: () => void;
  onFocusRow: (row: RowRef | null) => void;
}

export const ExercisePanel = memo(function ExercisePanel({
  ex, startedAt, actions,
}: { ex: WorkoutExercise; startedAt: number; actions: ExercisePanelActions }) {
  const { c } = useTheme();
  const s = useStyles();
  const best = refBest(ex);
  const doneCount = ex.sets.filter(st => st.done).length;
  const next = ex.sets.findIndex(st => !st.done);
  const prevOfNext = next > 0 ? ex.sets[next - 1] : null;
  const restSince = prevOfNext?.done && prevOfNext.doneAt ? prevOfNext.doneAt : null;
  const meta = [ex.muscle, lastTime(ex)].filter(Boolean).join(' · ');

  return (
    <View style={s.panel}>
      <View style={s.head}>
        <View style={s.headText}>
          <Txt variant="bodyStrong" numberOfLines={2} accessibilityRole="header">{ex.name}</Txt>
          <Txt variant="caption" tone="muted" numberOfLines={2}>{meta}</Txt>
        </View>
        <Txt
          variant="numSm"
          tone={doneCount === ex.sets.length ? 'accent' : 'muted'}
          accessibilityLabel={`${doneCount} of ${ex.sets.length} sets done`}
        >
          {doneCount}/{ex.sets.length}
        </Txt>
        <IconButton
          icon="ellipsis-horizontal"
          label={`Options for ${ex.name}`}
          onPress={() => actions.onOpenExercise(ex.uid)}
          filled={false}
        />
      </View>

      {ex.sets.map((set, i) => {
        const ghost = ghostFor(ex, i);
        return (
          <SetRow
            key={set.id}
            ex={ex}
            set={set}
            index={i}
            ghost={ghost}
            best={best}
            restSince={i === next ? restSince : null}
            startedAt={startedAt}
            showRir={i === next}
            prevDone={i > 0 && ex.sets[i - 1].done}
            onChange={changes => actions.onChangeSet(ex.uid, set.id, changes)}
            onComplete={() => actions.onCompleteSet(ex, set, ghost)}
            onOpenSet={() => actions.onOpenSet(ex.uid, set.id)}
            onRirHelp={actions.onRirHelp}
            onFocusRow={actions.onFocusRow}
          />
        );
      })}

      <PressableScale
        onPress={() => actions.onAddSet(ex.uid)}
        accessibilityLabel={`Add a set to ${ex.name}`}
        accessibilityHint="Copies the last set's numbers"
        style={s.addSet}
      >
        <View style={s.addStop}><Ionicons name="add" size={22} color={c.accentFg} /></View>
        <Txt variant="subStrong" tone="accent">Add set</Txt>
      </PressableScale>
    </View>
  );
});

const useStyles = makeStyles(c => ({
  panel: { backgroundColor: c.panel, borderRadius: radius.lg, paddingHorizontal: space.md },
  head: {
    flexDirection: 'row', alignItems: 'center', gap: space.xs,
    paddingTop: space.md, paddingBottom: space.sm, paddingLeft: space.xs,
  },
  headText: { flex: 1, gap: 2, paddingRight: space.sm },

  addSet: { flexDirection: 'row', alignItems: 'center', gap: COL_GAP, paddingTop: space.xs, paddingBottom: space.md },
  addStop: {
    width: SET_W, height: SET_W, borderRadius: radius.pill,
    borderWidth: 1.5, borderColor: c.border, borderStyle: 'dashed',
    alignItems: 'center', justifyContent: 'center',
  },
}));
