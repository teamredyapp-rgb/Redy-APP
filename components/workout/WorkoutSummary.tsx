/**
 * After a workout is saved: the body coloured by the sets each muscle got, what you
 * moved, your records and, one tap away, every set. The bookmark keeps it as a workout
 * of your own.
 */

import { useEffect, useState } from 'react';
import { AccessibilityInfo, BackHandler, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { BodyThumb } from '@/components/BodyArt';
import { LiftSets } from '@/components/train/LiftSets';
import { plural, shortVolume } from '@/components/train/format';
import { Button, Icon, PressableScale, Txt } from '@/components/ui';
import { ArtPage, type PageArt } from '@/components/ui/ArtPage';
import { BigName, ColourKey, Num, Row, RowIcon, SetFigure, Three } from '@/components/ui/figures';
import { TextField } from '@/components/ui/forms';
import { Sheet } from '@/components/ui/Sheet';
import { nameSize } from '@/components/WorkoutCard';
import { useAuth } from '@/lib/authContext';
import { saveWorkoutTemplate, type LogExerciseDetail } from '@/lib/database';
import { recordWords, type SetRecord } from '@/lib/liftHistory';
import { HEAT, HEAT_KEY, heatLook, liftLook } from '@/lib/muscles';
import type { WorkSet, WorkoutExercise } from '@/lib/workoutContext';
import { font, haptic, layout, makeStyles, space, useTheme } from '@/theme';
import { avgRestSec, bestSet, fmtRestWords, liftedLine, setNumbers, setTop } from './format';
import { listEnter } from './layout';

const ART: Omit<PageArt, 'look'> = { width: 430, top: -52, fade: [[0.22, 0], [0.34, 0.7], [0.42, 1]] };

export interface SummaryLift {
  ex: WorkoutExercise;
  /** As it was saved. */
  saved: LogExerciseDetail;
  record: { set: WorkSet; size: SetRecord } | null;
}

export interface SummaryData {
  /** Empty when the workout was never named. */
  name: string;
  /** Lifts with at least one finished set. */
  lifts: SummaryLift[];
  seconds: number;
  totalVolume: number;
  done: number;
  total: number;
}

function time(seconds: number): { value: string; unit: string } {
  if (seconds < 60) return { value: String(seconds), unit: 'sec' };
  const m = Math.round(seconds / 60);
  return m < 60 ? { value: String(m), unit: 'min' } : { value: `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, unit: 'h' };
}

/** A lift and the best set you did: the record, when there is one. */
function BestRow({ lift: { ex, record }, first }: { lift: SummaryLift; first: boolean }) {
  const { c } = useTheme();
  const s = useStyles();
  const set = record?.set ?? bestSet(ex);
  const { weight, reps } = set ? setNumbers(ex, set) : { weight: '0', reps: '0' };
  const color = record ? c.accent : undefined;
  const done = plural(ex.sets.filter(x => x.done).length, 'set');
  return (
    <Row
      first={first}
      big
      lead={<BodyThumb look={liftLook(ex)} />}
      title={ex.name}
      sub={record
        ? <Txt variant="sub" tone="muted" style={{ marginTop: 4 }}><Text style={s.record}>Record</Text>, {recordWords(record.size)}</Txt>
        : done}
      right={parseFloat(weight) > 0
        ? <SetFigure weight={weight} reps={reps} color={color} />
        : <Num value={reps} unit={reps === '1' ? 'rep' : 'reps'} color={color} />}
    />
  );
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
        const best = bestSet(ex);
        return {
          exerciseId: ex.exId,
          name: ex.name,
          muscle: ex.muscle,
          prevWeight: best ? setTop(ex, best) : 0,
          prevReps: parseInt(best?.reps ?? '', 10) || 0,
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
  const { name, lifts, seconds, totalVolume, done } = data;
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
  const records = lifts.filter(l => l.record);
  // Without a record, the two lifts you moved the most weight on
  const shown = records.length > 0 ? records : lifts.slice(0, 2);
  const rest = avgRestSec(lifts.map(l => l.ex));
  const look = heatLook(title, lifts.map(({ ex }) => ({ name: ex.name, muscle: ex.muscle, sets: ex.sets.filter(x => x.done && x.type !== 'W').length })));

  return (
    <>
      <ArtPage
        art={{ ...ART, look }}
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
          <BigName size={nameSize(title, 100, width || 357)} line={0.86} end="done">{title}</BigName>
        </View>
        <Txt tone="soft" style={s.line}>{liftedLine(totalVolume, done)}</Txt>
        <View style={{ marginBottom: 16 }}>
          <ColourKey small label="Sets" items={HEAT_KEY.map(k => ({ color: HEAT[k.colour], label: k.label }))} />
        </View>
        <Three
          items={[
            totalVolume > 0 ? { value: shortVolume(totalVolume), unit: 'lb', label: 'Moved' } : { value: done, label: done === 1 ? 'Set' : 'Sets' },
            { ...time(seconds), label: 'Time' },
            { value: records.length, label: records.length === 1 ? 'Record' : 'Records', color: records.length > 0 ? c.accent : undefined },
          ]}
        />
        <View style={{ height: 14 }} />
        {everySet ? (
          <Animated.View entering={listEnter}>
            {lifts.map(l => <LiftSets key={l.ex.uid} lift={l.saved} />)}
            {rest !== null && <Txt variant="sub" tone="muted" style={s.rest}>You rested {fmtRestWords(rest)} between sets on average.</Txt>}
          </Animated.View>
        ) : (
          <>
            {shown.map(l => <BestRow key={l.ex.uid} lift={l} first={false} />)}
            <Row
              lead={<View style={s.lead}><RowIcon name="barbell-outline" /></View>}
              title="See every set"
              sub={`${plural(done, 'set')} in ${plural(lifts.length, 'lift')}`}
              chevron
              onPress={() => setEverySet(true)}
            />
          </>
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
  line: { lineHeight: 23, marginTop: 14, marginBottom: 14 },
  record: { fontFamily: font.bold, color: c.accent },
  lead: { width: 52, alignItems: 'center' },
  rest: { borderTopWidth: 1, borderTopColor: c.line, paddingVertical: space.md },
  keep: {
    width: layout.buttonLg, height: layout.buttonLg, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.panelHiBorder,
  },
}));
