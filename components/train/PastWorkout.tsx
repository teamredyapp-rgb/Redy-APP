/**
 * A finished workout: the body coloured by the sets each muscle got, what you
 * moved, and every set. Delete (undoable) is at the very end.
 */

import { Text, View } from 'react-native';

import { BodyThumb } from '@/components/BodyArt';
import { Button, Txt } from '@/components/ui';
import { Big, BigName, ColourKey, Tag, Three, Unit } from '@/components/ui/figures';
import { FullSheet, type PageArt } from '@/components/ui/FullSheet';
import { nameSize } from '@/components/WorkoutCard';
import type { LogExerciseDetail, WorkoutLog } from '@/lib/database';
import { HEAT_KEY, heatLook, liftLook } from '@/lib/muscles';
import { bigType, font, makeStyles, useTheme } from '@/theme';
import { fmtDuration, funComparison, liftsWithRecord, longDate, shortVolume } from './format';

const ART: Omit<PageArt, 'look'> = { width: 420, top: -36, fade: [0.17, 0.27, 0.35], dark: 0.7 };
/** How many sets a muscle got, from few to many, as the body shows it. */
const HEAT: Record<(typeof HEAT_KEY)[number]['colour'], string> = { few: '#5F3FD0', some: '#B455F0', lots: '#FF6B57', main: '#C6FF3D' };

type LoggedSet = LogExerciseDetail['sets'][number];
interface SetGroup { weight: string; reps: string[]; warmUp: boolean; record: boolean; sides: boolean }

/** Sets done one after the other with the same weight share a line: "75 lb for 9 10 7 reps". */
function groupSets(sets: readonly LoggedSet[]): SetGroup[] {
  const groups: SetGroup[] = [];
  for (const set of sets) {
    const sides = !!(set.r_weight || set.r_reps);
    const weight = sides && set.r_weight !== set.weight ? `${set.weight || 0}/${set.r_weight || 0}` : String(set.weight || 0);
    const reps = sides ? `${set.reps || 0}/${set.r_reps || 0}` : String(set.reps || 0);
    const warmUp = set.type === 'W';
    const last = groups[groups.length - 1];
    if (last && last.weight === weight && last.warmUp === warmUp && last.sides === sides) {
      last.reps.push(reps);
      last.record ||= !!set.is_pr;
    } else {
      groups.push({ weight, reps: [reps], warmUp, record: !!set.is_pr, sides });
    }
  }
  return groups;
}

function SetLine({ group: g }: { group: SetGroup }) {
  const { c } = useTheme();
  const s = useStyles();
  const bodyweight = !(parseFloat(g.weight) > 0);
  const after = g.sides ? 'reps, left/right' : g.reps.length === 1 && g.reps[0] === '1' ? 'rep' : 'reps';
  return (
    <View
      accessible
      accessibilityLabel={`${g.warmUp ? 'Warm-up, ' : ''}${bodyweight ? 'bodyweight' : `${g.weight} pounds`} for ${g.reps.join(', ')} ${after}${g.record ? ', a record' : ''}`}
      style={s.setLine}
    >
      {bodyweight
        ? <Text maxFontSizeMultiplier={1.3} style={s.words}>Bodyweight</Text>
        : <Big size={26} color={g.record ? c.accent : g.warmUp ? c.textMuted : undefined}>{g.weight}<Unit color={c.textSoft}>lb</Unit></Big>}
      <Text maxFontSizeMultiplier={1.3} style={s.words}>
        for{' '}
        <Text style={[s.reps, g.warmUp && { color: c.textMuted }]}>{` ${g.reps.join(' ')} `}</Text>
        {' '}{after}{g.warmUp ? ', warm-up' : ''}
      </Text>
    </View>
  );
}

export function PastWorkout({ log, visible, onClose, onDelete }: {
  log: WorkoutLog; visible: boolean; onClose: () => void; onDelete: (log: WorkoutLog) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const detail: LogExerciseDetail[] = Array.isArray(log.sets_detail) ? log.sets_detail : [];
  const volume = log.total_volume ?? 0;
  const records = liftsWithRecord(log);
  const moved = shortVolume(volume);
  const fun = funComparison(volume);
  const look = heatLook(log.workout_name, detail.map(ex => ({ name: ex.name, muscle: ex.muscle, sets: ex.sets.filter(x => x.type !== 'W').length })));
  const line = [
    [log.logged_at && longDate(log.logged_at), log.duration && fmtDuration(log.duration)].filter(Boolean).join(', '),
    fun && `About ${fun} lifted`,
  ].filter(Boolean).map(t => `${t}.`).join(' ');

  return (
    <FullSheet visible={visible} onClose={onClose} art={{ ...ART, look }} fromTop={138}>
      <BigName size={nameSize(log.workout_name, 66, 340)}>{log.workout_name}</BigName>
      {!!line && <Txt variant="sub" tone="soft" style={s.line}>{line}</Txt>}
      <Three
        items={[
          { value: moved, unit: 'lb', label: 'Moved' },
          { value: log.exercises ?? detail.length, label: (log.exercises ?? detail.length) === 1 ? 'Lift' : 'Lifts' },
          { value: records, label: records === 1 ? 'Record' : 'Records', color: records > 0 ? c.accent : undefined },
        ]}
      />
      {detail.length > 0 && (
        <View style={s.key}><ColourKey small label="Sets" items={HEAT_KEY.map(k => ({ color: HEAT[k.colour], label: k.label }))} /></View>
      )}

      {detail.length === 0 && <Txt variant="sub" tone="muted" style={s.none}>No set-by-set detail was saved for this workout.</Txt>}
      {detail.map((ex, i) => (
        <View key={`${ex.exercise_id}-${i}`} style={s.lift}>
          <BodyThumb look={liftLook(ex)} />
          <View style={{ flex: 1 }}>
            <View style={s.liftHead}>
              <Txt variant="heading" numberOfLines={2} style={{ flexShrink: 1 }}>{ex.name}</Txt>
              {ex.sets.some(x => x.is_pr) && <Tag small>Record</Tag>}
            </View>
            {groupSets(ex.sets).map((g, k) => <SetLine key={k} group={g} />)}
          </View>
        </View>
      ))}

      {!!log.id && (
        <Button label="Delete workout" icon="trash-outline" variant="danger" size="md" haptic="medium" onPress={() => onDelete(log)} style={{ marginTop: 20 }} />
      )}
    </FullSheet>
  );
}

const useStyles = makeStyles(c => ({
  line: { fontSize: 16, lineHeight: 19, marginTop: 8, marginBottom: 14 },
  key: { marginTop: 14, marginBottom: 12 },
  none: { paddingVertical: 16 },
  lift: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 11, paddingBottom: 10 },
  liftHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  setLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 16, marginTop: 3 },
  words: { fontFamily: font.semibold, fontSize: 15, lineHeight: 24, color: c.textSoft },
  reps: { ...bigType(22), marginVertical: 0, color: c.text },
}));
