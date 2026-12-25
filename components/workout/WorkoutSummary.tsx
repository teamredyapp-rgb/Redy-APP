/**
 * After a workout is saved: the body coloured by the sets each muscle got, what you
 * moved, your records and, one tap away, every set. The bookmark keeps it as a workout
 * of your own.
 */

import { useEffect, useState } from 'react';
import { AccessibilityInfo, BackHandler, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { StoryRow } from '@/components/story/StoryRow';
import { LiftSets } from '@/components/train/LiftSets';
import { plural } from '@/components/train/format';
import { Button, Icon, PressableScale, Txt } from '@/components/ui';
import { ArtPage } from '@/components/ui/ArtPage';
import { Row, RowIcon } from '@/components/ui/figures';
import { TextField } from '@/components/ui/forms';
import { Sheet } from '@/components/ui/Sheet';
import { useAuth } from '@/lib/authContext';
import { saveWorkoutTemplate, type LogExerciseDetail, type WorkoutLog } from '@/lib/database';
import { numbersOf, recordWords, type SetRecord } from '@/lib/liftHistory';
import type { WorkSet, WorkoutExercise } from '@/lib/workoutContext';
import { haptic, layout, makeStyles, space, useTheme } from '@/theme';
import { bestLifts, doneArt, doneLift, DoneLiftRow, DoneWords } from './DoneWords';
import { avgRestSec, bestSet, fmtRestWords } from './format';
import { listEnter } from './layout';

export interface SummaryLift {
  ex: WorkoutExercise;
  /** As it was saved. */
  saved: LogExerciseDetail;
  record: { set: WorkSet; size: SetRecord } | null;
}

export interface SummaryData {
  /** The workout as it was saved. */
  log: WorkoutLog;
  /** Empty when the workout was never named. */
  name: string;
  /** Lifts with at least one finished set. */
  lifts: SummaryLift[];
  seconds: number;
  totalVolume: number;
  done: number;
  total: number;
}

function SaveTemplateSheet({ visible, onClose, startName, lifts, onSaved }: {
  visible: boolean; onClose: () => void; startName: string; lifts: readonly SummaryLift[]; onSaved: () => void;
}) {
  const { userId } = useAuth();
  const [name, setName] = useState(startName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) { setError('Give your workout a name.'); return; }
    setError('');
    setSaving(true);
    try {
      await saveWorkoutTemplate(userId ?? '', trimmed, lifts.map(({ ex }, i) => {
        const set = bestSet(ex);
        const best = set && numbersOf(ex, set);
        return {
          exerciseId: ex.exId,
          name: ex.name,
          muscle: ex.muscle,
          prevWeight: best?.weight ?? 0,
          prevReps: best?.reps ?? 0,
          sortOrder: i,
          unilateral: !!ex.unilateral,
        };
      }));
      haptic('success');
      onSaved();
    } catch {
      setError("Couldn't save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Keep this workout"
      footer={<Button label="Save workout" onPress={() => { void save(); }} loading={saving} />}
    >
      <Txt tone="soft" style={{ lineHeight: 24, marginBottom: 14 }}>It gets a card on Train, with today&apos;s numbers to beat next time.</Txt>
      <TextField
        label="Workout name"
        value={name}
        onChangeText={t => { setName(t); if (error) setError(''); }}
        placeholder="Push Day A"
        autoCapitalize="words"
        maxLength={60}
        returnKeyType="done"
        onSubmitEditing={() => { void save(); }}
        error={error || undefined}
      />
    </Sheet>
  );
}

export function WorkoutSummary({ data, onDone }: { data: SummaryData; onDone: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  const { log, name, lifts, seconds, totalVolume, done } = data;
  const [width, setWidth] = useState(0);
  const [everySet, setEverySet] = useState(false);
  const [keeping, setKeeping] = useState({ open: false, key: 0 });
  const [kept, setKept] = useState(false);

  // Android back finishes, like Done: the workout is already saved
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onDone(); return true; });
    return () => sub.remove();
  }, [onDone]);

  const title = name || 'Workout';
  const rows = lifts.map(({ ex, record }) => doneLift(ex, record && { set: record.set, by: recordWords(record.size) }));
  const rest = avgRestSec(lifts.map(l => l.ex));

  return (
    <>
      <ArtPage
        art={doneArt(title, rows)}
        fromTop={104}
        toBottom
        footer={(
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PressableScale
              onPress={() => setKeeping(k => ({ open: true, key: k.key + 1 }))}
              haptic="select"
              disabled={kept}
              accessibilityLabel={kept ? 'Saved to your workouts' : 'Save as my workout'}
              style={s.keep}
            >
              <Icon name={kept ? 'checkmark' : 'bookmark-outline'} size={24} color={kept ? c.accent : c.text} />
            </PressableScale>
            <Button label="Done" onPress={onDone} style={{ flex: 1 }} />
          </View>
        )}
      >
        <View onLayout={e => setWidth(e.nativeEvent.layout.width)}>
          <DoneWords title={title} lifts={rows} seconds={seconds} volume={totalVolume} width={width || 357} />
        </View>
        <View style={{ height: 14 }} />
        {everySet ? (
          <Animated.View entering={listEnter}>
            {lifts.map(l => <LiftSets key={l.ex.uid} lift={l.saved} />)}
            {rest !== null && <Txt variant="sub" tone="muted" style={s.rest}>You rested {fmtRestWords(rest)} between sets on average.</Txt>}
          </Animated.View>
        ) : bestLifts(rows).map(l => <DoneLiftRow key={l.key} lift={l} />)}
        <StoryRow workout={log} />
        {!everySet && (
          <Row
            lead={<View style={s.lead}><RowIcon name="barbell-outline" /></View>}
            title="See every set"
            sub={`${plural(done, 'set')} in ${plural(lifts.length, 'lift')}`}
            chevron
            onPress={() => setEverySet(true)}
          />
        )}
      </ArtPage>

      <SaveTemplateSheet
        key={keeping.key}
        visible={keeping.open}
        onClose={() => setKeeping(k => ({ ...k, open: false }))}
        startName={name}
        lifts={lifts}
        onSaved={() => {
          setKeeping(k => ({ ...k, open: false }));
          setKept(true);
          AccessibilityInfo.announceForAccessibility('Saved to your workouts');
        }}
      />
    </>
  );
}

const useStyles = makeStyles(c => ({
  lead: { width: 52, alignItems: 'center' },
  rest: { borderTopWidth: 1, borderTopColor: c.line, paddingVertical: space.md },
  keep: {
    width: layout.buttonLg, height: layout.buttonLg, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.panelHiBorder,
  },
}));
