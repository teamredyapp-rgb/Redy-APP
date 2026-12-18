/**
 * Free kits and saved workouts on the Train tab: a row that previews the
 * workout (tap the name) or starts it straight away (the play button), and the
 * preview sheet with its exercises.
 */

import { View } from 'react-native';

import { IconButton, ListRow, PressableScale, SectionLabel, Txt } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { layout, makeStyles, space } from '@/theme';
import { ActionButton } from './ActionButton';
import { hasDetailPage } from './format';

// ─── Row ───────────────────────────────────────────────────────────────────────

export function WorkoutRow({
  title, sub, onOpen, onStart, divider = true,
}: { title: string; sub: string; onOpen: () => void; onStart: () => void; divider?: boolean }) {
  const s = useStyles();
  return (
    <View style={[s.row, divider && s.divider]}>
      <PressableScale
        onPress={onOpen}
        accessibilityLabel={`${title}. ${sub}`}
        accessibilityHint="Shows the exercises"
        style={s.rowMain}
      >
        <Txt variant="bodyStrong" numberOfLines={1}>{title}</Txt>
        <Txt variant="sub" tone="muted" numberOfLines={2}>{sub}</Txt>
      </PressableScale>
      <IconButton icon="play" tone="accent" label={`Start ${title}`} onPress={onStart} />
    </View>
  );
}

// ─── Preview sheet ─────────────────────────────────────────────────────────────

export interface PreviewExercise {
  key: string;
  exId: string;
  name: string;
  /** Right-hand detail, for example "2 sets" or last time's numbers. */
  detail?: string;
}

export function WorkoutPreviewSheet({
  visible, onClose, title, meta, exercises, onStart, onOpenExercise, onDelete,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  meta: string;
  exercises: PreviewExercise[];
  onStart: () => void;
  onOpenExercise: (exerciseId: string) => void;
  /** Only your own saved workouts can be deleted, not the free kits. */
  onDelete?: () => void;
}) {
  const s = useStyles();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      footer={<ActionButton label="Start workout" icon="play" onPress={onStart} accessibilityLabel={`Start ${title}`} />}
    >
      <Txt variant="numSm" tone="muted" style={s.meta}>{meta}</Txt>
      <SectionLabel>Exercises</SectionLabel>
      {exercises.length === 0 ? (
        <Txt variant="sub" tone="muted" style={s.none}>No exercises saved in this workout yet. Add them as you go.</Txt>
      ) : exercises.map((ex, i) => {
        const linked = hasDetailPage(ex.exId);
        return (
          <ListRow
            key={ex.key}
            title={ex.name}
            value={ex.detail}
            divider={i < exercises.length - 1}
            onPress={linked ? () => onOpenExercise(ex.exId) : undefined}
            accessibilityLabel={linked ? `${ex.name}${ex.detail ? `, ${ex.detail}` : ''}. Opens exercise details` : undefined}
          />
        );
      })}
      {onDelete && (
        <ActionButton
          label="Delete workout"
          icon="trash-outline"
          variant="danger"
          size="md"
          haptic="medium"
          onPress={onDelete}
          accessibilityHint="You can undo this for a few seconds"
          style={s.delete}
        />
      )}
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: layout.row },
  divider: { borderBottomWidth: 1, borderBottomColor: c.line },
  rowMain: { flex: 1, minHeight: layout.row, justifyContent: 'center', paddingVertical: space.sm },
  meta: { marginBottom: space.lg },
  none: { paddingVertical: space.md },
  delete: { marginTop: space.xl },
}));
