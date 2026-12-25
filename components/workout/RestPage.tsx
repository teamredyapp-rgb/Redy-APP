/**
 * Resting: the set you just did over the muscles it worked, and the time left. It
 * opens by itself after a record, and from the clock in the header.
 */

import { Text, View } from 'react-native';

import { fmtClock } from '@/components/train/format';
import { Button, Txt } from '@/components/ui';
import { ArtPage, type PageArt } from '@/components/ui/ArtPage';
import { Bar, Big, Tag } from '@/components/ui/figures';
import { numbersOf, recordSize, type LiftPast, type SetRecord } from '@/lib/liftHistory';
import { gradedLook } from '@/lib/muscles';
import { useWorkout, type WorkSet, type WorkoutExercise } from '@/lib/workoutContext';
import { font, makeStyles, useTheme } from '@/theme';
import { fmtRestWords, setNumbers } from './format';
import { NextLine } from './NextLine';
import { useRest } from './useRest';
import { WorkoutHead } from './WorkoutHead';

const ART: Omit<PageArt, 'look'> = { width: 470, top: -34, fade: [[0, 0.35], [0.14, 0], [0.3, 0.12], [0.41, 0.86], [0.5, 1]] };
/** The set as big as it goes on one line. */
const BIG = 104;
const DIGITS_ROOM = 250;
const DAY = 86_400_000;

/** "You have added 35 lb since October", once there is a while to look back on. */
function added(top: number, past: LiftPast | undefined, now: number): { lb: number; since: string } | null {
  if (!past || past.first.weight <= 0 || top <= past.first.weight) return null;
  const first = new Date(past.firstAt);
  const days = (now - first.getTime()) / DAY;
  if (days < 14) return null;
  const since = first.toLocaleDateString('en-US', days > 330 ? { month: 'long', year: 'numeric' } : { month: 'long' });
  return { lb: Math.round((top - past.first.weight) * 100) / 100, since };
}

export function RestPage({ ex, set, record, past, next, title, onBack, onFinish }: {
  ex: WorkoutExercise;
  /** The set you just did. */
  set: WorkSet;
  record?: SetRecord;
  past: LiftPast | undefined;
  next: { name: string; weight: string; reps: string } | null;
  title: string;
  onBack: () => void;
  onFinish: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const { changeRest, skipRest } = useWorkout();
  const rest = useRest();
  const { weight, reps } = setNumbers(ex, set);
  const loaded = weight !== '0';
  const digits = [...(loaded ? weight + reps : reps)].reduce((w, ch) => w + (ch === '.' ? 0.2 : 0.47), 0);
  const size = Math.min(BIG, Math.floor(DIGITS_ROOM / digits));
  const since = added(numbersOf(ex, set).weight, past, set.doneAt ?? 0);
  const left = rest?.left ?? 0;

  return (
    <ArtPage
      art={{ ...ART, look: gradedLook(ex) }}
      fromTop={190}
      toBottom
      header={<WorkoutHead title={title} onBack={onBack} backLabel="Back to your set" action="Finish" onAction={onFinish} actionLabel="Finish and save workout" />}
      footer={<Button label="Skip rest" onPress={skipRest} />}
    >
      {record && <View style={{ alignSelf: 'flex-start' }}><Tag size="lg">{`New record, up ${recordSize(record)}`}</Tag></View>}
      <View accessible accessibilityLabel={`${loaded ? `${weight} pounds for ` : ''}${reps} reps`} style={s.set}>
        {loaded && <><Big size={size} black line={0.84}>{weight}</Big><Text style={s.unit}>lb</Text><Text style={s.times}>×</Text></>}
        <Big size={size} black line={0.84}>{reps}</Big><Text style={s.unit}>{reps === '1' ? 'rep' : 'reps'}</Text>
      </View>
      <Txt tone="soft" style={s.line}>
        {ex.name}.{' '}
        {since
          ? <>You have added <Text style={{ fontFamily: font.bold, color: c.accent }}>{since.lb} lb</Text> since {since.since}.</>
          : past && !record ? `Your best is ${past.best.weight > 0 ? `${past.best.weight} lb for ` : ''}${past.best.reps} ${past.best.reps === 1 ? 'rep' : 'reps'}.` : null}
      </Txt>

      <View style={s.rest}>
        <View accessible accessibilityRole="timer" accessibilityLabel={`Rest, ${fmtRestWords(left)} left`}>
          <Txt variant="bodyStrong">Rest</Txt>
          <Big size={112} black line={0.82} color={c.violet} maxFontSizeMultiplier={1.1} style={s.clock}>{fmtClock(left)}</Big>
        </View>
        <View style={s.steps}>
          <Button label="−15" size="md" variant="secondary" haptic="select" onPress={() => changeRest(-15)} accessibilityLabel="Rest 15 seconds less" />
          <Button label="+15" size="md" variant="secondary" haptic="select" onPress={() => changeRest(15)} accessibilityLabel="Rest 15 seconds more" />
        </View>
      </View>
      <View style={s.bar}><Bar value={rest ? left / rest.total : 0} color={c.violet} /></View>
      <View style={{ paddingBottom: 4 }}><NextLine next={next} size={16} /></View>
    </ArtPage>
  );
}

const useStyles = makeStyles(c => ({
  set: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 14, marginLeft: -3 },
  unit: { fontFamily: font.bold, fontSize: 20, color: c.textSoft },
  times: { fontFamily: font.bold, fontSize: 28, color: c.textMuted, paddingHorizontal: 2 },
  line: { fontSize: 16, lineHeight: 21, marginTop: 8 },
  rest: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', rowGap: 12,
    marginTop: 26, paddingTop: 18, borderTopWidth: 1, borderTopColor: c.meterOff,
  },
  clock: { marginTop: 7, fontVariant: ['tabular-nums'] },
  steps: { flexDirection: 'row', gap: 8, paddingBottom: 4 },
  bar: { marginTop: 16, marginBottom: 14 },
}));
