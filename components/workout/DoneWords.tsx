/**
 * A finished workout in words: its name, what it weighed, three numbers and its best
 * lifts. The page after a workout and a friend's story both say it this way.
 */

import { Text, View } from 'react-native';

import { BodyThumb } from '@/components/BodyArt';
import { plural, shortVolume } from '@/components/train/format';
import { Txt } from '@/components/ui';
import type { PageArt } from '@/components/ui/ArtPage';
import { BigName, ColourKey, Num, Row, SetFigure, Three } from '@/components/ui/figures';
import { nameSize } from '@/components/WorkoutCard';
import type { LogExerciseDetail } from '@/lib/database';
import { HEAT, HEAT_KEY, heatLook, liftLook, type NamedLift } from '@/lib/muscles';
import type { SetType, WorkSet, WorkoutExercise } from '@/lib/workoutContext';
import { font, makeStyles, useTheme } from '@/theme';
import { bestSet, liftedLine, setNumbers } from './format';

const ART: Omit<PageArt, 'look'> = { width: 430, top: -52, fade: [[0.22, 0], [0.34, 0.7], [0.42, 1]] };

export interface DoneLift extends NamedLift {
  key: string;
  /** Finished sets, and how many of them were not a warm-up. */
  sets: number;
  working: number;
  /** The record when there is one, or else the best set. */
  weight: string;
  reps: string;
  record: boolean;
  /** "up 5 lb", when that is known. */
  by?: string;
}

/** A lift as it is on the page. `record` is the set that is one. */
export function doneLift(ex: WorkoutExercise, record?: { set: WorkSet; by?: string } | null): DoneLift {
  const done = ex.sets.filter(x => x.done);
  const set = record?.set ?? bestSet(ex);
  return {
    key: ex.uid,
    name: ex.name,
    muscle: ex.muscle,
    sets: done.length,
    working: done.filter(x => x.type !== 'W').length,
    ...(set ? setNumbers(ex, set) : { weight: '0', reps: '0' }),
    record: !!record,
    by: record?.by,
  };
}

/** The same from a saved workout. */
export function savedLift(saved: LogExerciseDetail, index: number): DoneLift {
  const sets = saved.sets.map((x, i): WorkSet & { pr: boolean } => ({
    id: String(i), type: x.type as SetType, weight: x.weight, reps: x.reps, rWeight: x.r_weight, rReps: x.r_reps,
    rir: 0, done: true, doneAt: null, pr: !!x.is_pr,
  }));
  const ex: WorkoutExercise = {
    uid: String(index), exId: saved.exercise_id, name: saved.name, muscle: saved.muscle, unilateral: saved.unilateral,
    prevWeight: '', prevReps: '', sets,
  };
  const record = bestSet({ ...ex, sets: sets.filter(x => x.pr) });
  return doneLift(ex, record && { set: record });
}

/** The body behind it, coloured by the sets each muscle got. */
export const doneArt = (title: string, lifts: readonly DoneLift[]): PageArt =>
  ({ ...ART, look: heatLook(title, lifts.map(l => ({ name: l.name, muscle: l.muscle, sets: l.working }))) });

/** The records, or the two lifts done first when there are none. */
export function bestLifts(lifts: readonly DoneLift[]): readonly DoneLift[] {
  const records = lifts.filter(l => l.record);
  return records.length > 0 ? records : lifts.slice(0, 2);
}

function time(seconds: number): { value: string; unit: string } {
  if (seconds < 60) return { value: String(seconds), unit: 'sec' };
  const m = Math.round(seconds / 60);
  return m < 60 ? { value: String(m), unit: 'min' } : { value: `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, unit: 'h' };
}

/** A lift and the best set of it. */
export function DoneLiftRow({ lift }: { lift: DoneLift }) {
  const { c } = useTheme();
  const s = useStyles();
  const color = lift.record ? c.accent : undefined;
  return (
    <Row
      big
      lead={<BodyThumb look={liftLook(lift)} />}
      title={lift.name}
      sub={lift.record
        ? <Txt variant="sub" tone="muted" style={{ marginTop: 4 }}><Text style={s.record}>Record</Text>{!!lift.by && `, ${lift.by}`}</Txt>
        : plural(lift.sets, 'set')}
      right={parseFloat(lift.weight) > 0
        ? <SetFigure weight={lift.weight} reps={lift.reps} color={color} />
        : <Num value={lift.reps} unit={lift.reps === '1' ? 'rep' : 'reps'} color={color} />}
    />
  );
}

export function DoneWords({ title, who, lifts, seconds, volume, width }: {
  title: string;
  /** "Dani", on somebody else's. */
  who?: string;
  lifts: readonly DoneLift[];
  seconds: number;
  /** In pounds. */
  volume: number;
  /** Room for the words. */
  width: number;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const sets = lifts.reduce((n, l) => n + l.sets, 0);
  const records = lifts.filter(l => l.record).length;
  return (
    <>
      <BigName size={nameSize(title, 100, width)} line={0.86} end="done">{title}</BigName>
      <Txt tone="soft" style={s.line}>{liftedLine(volume, sets, who)}</Txt>
      <View style={{ marginBottom: 16 }}>
        <ColourKey small label="Sets" items={HEAT_KEY.map(k => ({ color: HEAT[k.colour], label: k.label }))} />
      </View>
      <Three
        items={[
          volume > 0 ? { value: shortVolume(volume), unit: 'lb', label: 'Moved' } : { value: sets, label: sets === 1 ? 'Set' : 'Sets' },
          { ...time(seconds), label: 'Time' },
          { value: records, label: records === 1 ? 'Record' : 'Records', color: records > 0 ? c.accent : undefined },
        ]}
      />
    </>
  );
}

const useStyles = makeStyles(c => ({
  line: { lineHeight: 23, marginTop: 14, marginBottom: 14 },
  record: { fontFamily: font.bold, color: c.accent },
}));
