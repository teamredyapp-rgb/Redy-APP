/**
 * A finished workout: the body coloured by the sets each muscle got, what you
 * moved, and every set. Delete (undoable) is at the very end.
 */

import { View } from 'react-native';

import { Button, Txt } from '@/components/ui';
import { BigName, ColourKey, Three } from '@/components/ui/figures';
import { FullSheet, type PageArt } from '@/components/ui/FullSheet';
import { nameSize } from '@/components/WorkoutCard';
import type { LogExerciseDetail, WorkoutLog } from '@/lib/database';
import { HEAT, HEAT_KEY, heatLook } from '@/lib/muscles';
import { makeStyles, useTheme } from '@/theme';
import { fmtDuration, funComparison, liftsWithRecord, longDate, shortVolume } from './format';
import { LiftSets } from './LiftSets';

const ART: Omit<PageArt, 'look'> = { width: 420, top: -36, fade: [[0.17, 0], [0.27, 0.7], [0.35, 1]] };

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
        <LiftSets key={`${ex.exercise_id}-${i}`} lift={ex} />
      ))}

      {!!log.id && (
        <Button label="Delete workout" icon="trash-outline" variant="danger" size="md" haptic="medium" onPress={() => onDelete(log)} style={{ marginTop: 20 }} />
      )}
    </FullSheet>
  );
}

const useStyles = makeStyles(() => ({
  line: { fontSize: 16, lineHeight: 19, marginTop: 8, marginBottom: 14 },
  key: { marginTop: 14, marginBottom: 12 },
  none: { paddingVertical: 16 },
}));
