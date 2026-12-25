/** Every lift in this workout: what is done, what is up now and what is left. Tap one to go to it. */

import { ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { BodyThumb } from '@/components/BodyArt';
import { plural } from '@/components/train/format';
import { Button, Icon, IconButton, PressableScale, Txt } from '@/components/ui';
import { Row, Tag } from '@/components/ui/figures';
import { suggestion, pastOf, type LiftHistory } from '@/lib/liftHistory';
import { liftLook } from '@/lib/muscles';
import type { WorkoutExercise } from '@/lib/workoutContext';
import { layout, makeStyles, minHit, useTheme } from '@/theme';
import { isDone } from './format';
import { listEnter, listExit, listLayout } from './layout';

function numbers(ex: WorkoutExercise, history: LiftHistory): string {
  const next = Math.max(0, ex.sets.findIndex(s => !s.done));
  const suggested = suggestion(ex, next, pastOf(history, ex.name));
  const weight = ex.sets[next].weight || suggested.weight;
  const reps = ex.sets[next].reps || suggested.reps;
  return [parseFloat(weight) > 0 && `${weight} lb`, parseInt(reps, 10) > 0 && `${reps} ${reps === '1' ? 'rep' : 'reps'}`].filter(Boolean).join(' × ');
}

export function LiftList({ exercises, current, history, onPick, onOptions, onAdd, onRename }: {
  exercises: WorkoutExercise[];
  /** The lift with the set you go back to. */
  current: string | null;
  history: LiftHistory;
  onPick: (uid: string) => void;
  onOptions: (uid: string) => void;
  onAdd: () => void;
  onRename: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.list}>
      {exercises.map((ex, i) => {
        const done = ex.sets.filter(x => x.done).length;
        const finished = isDone(ex);
        const now = ex.uid === current && !finished;
        const detail = numbers(ex, history);
        const sub = finished || (done > 0 && !now)
          ? `${done} of ${plural(ex.sets.length, 'set')} done`
          : now ? ['Now', detail].filter(Boolean).join(', ') : [plural(ex.sets.length, 'set'), detail].filter(Boolean).join(', ');
        return (
          <Animated.View key={ex.uid} layout={listLayout} entering={listEnter} exiting={listExit}>
            <Row
              first={i === 0}
              big
              minHeight={72}
              lead={<BodyThumb look={liftLook(ex)} />}
              title={ex.name}
              sub={sub}
              onPress={() => onPick(ex.uid)}
              accessibilityLabel={`${ex.name}. ${sub}`}
              accessibilityHint="Goes to this lift"
              whole={finished || now}
              right={finished
                ? <View style={s.check}><Icon name="checkmark" size={22} color={c.onAccent} /></View>
                : now ? <Tag>Up now</Tag>
                  : <IconButton icon="ellipsis-horizontal" label={`Options for ${ex.name}`} tone="muted" filled={false} onPress={() => onOptions(ex.uid)} style={s.more} />}
            />
          </Animated.View>
        );
      })}
      <Button label="Add a lift" icon="add" variant="secondary" haptic="select" onPress={onAdd} style={{ marginTop: 14 }} />
      <PressableScale onPress={onRename} accessibilityLabel="Rename this workout" style={s.rename}>
        <Txt variant="subStrong" tone="muted">Rename this workout</Txt>
      </PressableScale>
    </ScrollView>
  );
}

const useStyles = makeStyles(c => ({
  list: { paddingHorizontal: layout.screenPad, paddingBottom: 16 },
  check: { width: minHit, height: minHit, borderRadius: minHit / 2, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  more: { alignItems: 'flex-end', marginRight: 0 },
  rename: { alignSelf: 'center', minHeight: minHit, justifyContent: 'center', paddingHorizontal: 16, marginTop: 6 },
}));
