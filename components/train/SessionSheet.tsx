/**
 * Summary of a logged session: volume, exercises and PRs, a fun way to
 * picture the volume, every set with its PR marks, and Delete (undoable) last.
 */

import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { SectionLabel, Txt } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import type { LogExerciseDetail, WorkoutLog } from '@/lib/database';
import { formatSet } from '@/lib/sets';
import { makeStyles, space, useTheme } from '@/theme';
import { ActionButton } from './ActionButton';
import { fmtDuration, fmtVolume, fullDate, funComparison } from './format';

export function SessionSheet({
  log, visible, onClose, onDelete,
}: {
  log: WorkoutLog | null;
  visible: boolean;
  onClose: () => void;
  onDelete: (log: WorkoutLog) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  if (!log) return null;

  const detail: LogExerciseDetail[] = Array.isArray(log.sets_detail) ? log.sets_detail : [];
  const volume = log.total_volume ?? 0;
  const prCount = detail.reduce((n, ex) => n + ex.sets.filter(set => set.is_pr).length, 0);
  const meta = [log.logged_at ? fullDate(log.logged_at) : null, log.duration ? fmtDuration(log.duration) : null]
    .filter(Boolean).join(' · ');
  const fun = volume > 0 ? funComparison(volume) : null;

  const stats = [
    { label: 'Volume', value: volume > 0 ? fmtVolume(volume) : '–' },
    { label: 'Exercises', value: String(log.exercises ?? detail.length) },
    { label: prCount === 1 ? 'PR' : 'PRs', value: String(prCount), accent: prCount > 0 },
  ];

  return (
    <Sheet visible={visible} onClose={onClose} title={log.workout_name}>
      {!!meta && <Txt variant="numSm" tone="muted" style={s.meta}>{meta}</Txt>}

      <View style={s.stats}>
        {stats.map((st, i) => (
          <View
            key={st.label}
            style={[s.stat, i > 0 && s.statDivider]}
            accessible
            accessibilityLabel={`${st.label}: ${st.value}`}
          >
            <Txt variant="num" tone={st.accent ? 'accent' : 'text'}>{st.value}</Txt>
            <Txt variant="caption" tone="muted">{st.label}</Txt>
          </View>
        ))}
      </View>

      {!!fun && <Txt variant="sub" tone="muted" style={s.fun}>That&apos;s about {fun} lifted this session.</Txt>}

      <SectionLabel style={s.label}>Exercises</SectionLabel>
      {detail.length === 0 ? (
        <Txt variant="sub" tone="muted" style={s.none}>No set-by-set detail was saved for this session.</Txt>
      ) : detail.map((ex, ei) => (
        <View key={`${ex.exercise_id}-${ei}`} style={[s.exercise, ei > 0 && s.exerciseDivider]}>
          <View style={s.exHead}>
            <Txt variant="bodyStrong" numberOfLines={1} style={s.flex}>{ex.name}</Txt>
            {!!ex.muscle && <Txt variant="caption" tone="muted">{ex.muscle}</Txt>}
          </View>
          {ex.sets.map((set, si) => (
            <View
              key={si}
              style={s.setRow}
              accessible
              accessibilityLabel={`Set ${si + 1}: ${formatSet(set.weight, set.reps, set.r_weight, set.r_reps)}${set.is_pr ? ', personal record' : ''}`}
            >
              <Txt variant="numSm" tone="muted" style={s.setNum}>{si + 1}</Txt>
              <Txt variant="numSm" style={s.flex}>{formatSet(set.weight, set.reps, set.r_weight, set.r_reps)}</Txt>
              {set.is_pr && (
                <View style={s.pr}>
                  <Ionicons name="trophy-outline" size={16} color={c.accentFg} />
                  <Txt variant="subStrong" tone="accent">PR</Txt>
                </View>
              )}
            </View>
          ))}
        </View>
      ))}

      {!!log.id && (
        <ActionButton
          label="Delete session"
          icon="trash-outline"
          variant="danger"
          size="md"
          haptic="medium"
          onPress={() => onDelete(log)}
          accessibilityHint="You can undo this for a few seconds"
          style={s.delete}
        />
      )}
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  meta: { marginBottom: space.lg },
  stats: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line },
  stat: { flex: 1, alignItems: 'center', paddingVertical: space.md, gap: 2 },
  statDivider: { borderLeftWidth: 1, borderLeftColor: c.line },
  fun: { marginTop: space.md, textAlign: 'center' },
  label: { marginTop: space.xl, marginBottom: space.xs },
  none: { paddingVertical: space.md },
  exercise: { paddingVertical: space.md, gap: space.xs },
  exerciseDivider: { borderTopWidth: 1, borderTopColor: c.line },
  exHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 28 },
  setNum: { width: 24 },
  pr: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  delete: { marginTop: space.xl },
}));
