/**
 * The logger's bottom sheets: a set's type and delete, an exercise's options
 * (its info page, left / right, remove) and what reps in reserve means. Destructive actions
 * are last, red, and undoable from the toast once the sheet has closed.
 */

import { Ionicons } from '@expo/vector-icons';
import { Switch, View } from 'react-native';

import { ListRow, PressableScale, SectionLabel, Txt, type IconName } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import type { SetType } from '@/lib/workoutContext';
import { layout, makeStyles, minHit, radius, space, useTheme } from '@/theme';
import { SET_TYPE_ORDER, SET_TYPES } from './format';

/** A row in a sheet that does one thing (no chevron: it does not lead anywhere). */
function ActionRow({
  icon, title, sub, onPress, danger, divider = true,
}: { icon: IconName; title: string; sub?: string; onPress: () => void; danger?: boolean; divider?: boolean }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <PressableScale onPress={onPress} accessibilityLabel={title} accessibilityHint={sub} style={[s.row, divider && s.rowDivider]}>
      <Ionicons name={icon} size={24} color={danger ? c.danger : c.accentFg} style={s.rowIcon} />
      <View style={s.rowText}>
        <Txt variant="bodyStrong" tone={danger ? 'danger' : 'text'}>{title}</Txt>
        {!!sub && <Txt variant="sub" tone="muted">{sub}</Txt>}
      </View>
    </PressableScale>
  );
}

// ─── Set: type and delete ──────────────────────────────────────────────────────

export function SetSheet({
  visible, onClose, setNumber, exerciseName, current, onlySet, onSelectType, onDelete,
}: {
  visible: boolean;
  onClose: () => void;
  setNumber: number;
  exerciseName: string;
  current: SetType;
  /** Deleting the only set removes the exercise too (the workout keeps no empty exercises). */
  onlySet: boolean;
  onSelectType: (t: SetType) => void;
  onDelete: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <Sheet visible={visible} onClose={onClose} title={`Set ${setNumber}`}>
      <Txt variant="sub" tone="muted" style={s.lead} numberOfLines={1}>{exerciseName}</Txt>
      <SectionLabel>Set type</SectionLabel>
      {SET_TYPE_ORDER.map((t, i) => {
        const selected = t === current;
        return (
          <PressableScale
            key={t}
            onPress={() => onSelectType(t)}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={`${SET_TYPES[t].label}. ${SET_TYPES[t].desc}`}
            style={[s.row, i < SET_TYPE_ORDER.length - 1 && s.rowDivider]}
          >
            <View style={[s.code, selected && s.codeOn]}>
              <Txt variant="numSm" tone={selected ? 'onAccent' : 'text'}>{t}</Txt>
            </View>
            <View style={s.rowText}>
              <Txt variant={selected ? 'bodyStrong' : 'body'}>{SET_TYPES[t].label}</Txt>
              <Txt variant="sub" tone="muted">{SET_TYPES[t].desc}</Txt>
            </View>
            {selected && <Ionicons name="checkmark-circle" size={24} color={c.accentFg} />}
          </PressableScale>
        );
      })}

      <View style={s.dangerZone}>
        <ActionRow
          icon="trash-outline"
          danger
          divider={false}
          title={onlySet ? 'Delete set and remove exercise' : 'Delete set'}
          sub={onlySet
            ? `This is the only set, so ${exerciseName} leaves the workout too. You can undo.`
            : 'You can undo this for a few seconds.'}
          onPress={onDelete}
        />
      </View>
    </Sheet>
  );
}

// ─── Exercise options ──────────────────────────────────────────────────────────

export function ExerciseSheet({
  visible, onClose, name, setCount, unilateral, onInfo, onToggleUnilateral, onRemove,
}: {
  visible: boolean;
  onClose: () => void;
  name: string;
  setCount: number;
  unilateral: boolean;
  /** Missing for custom exercises: they have no detail page. */
  onInfo?: () => void;
  onToggleUnilateral: () => void;
  onRemove: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <Sheet visible={visible} onClose={onClose} title={name}>
      {onInfo && (
        <ListRow
          icon="information-circle-outline"
          title="Muscles and tips"
          sub="What it works, its level and coaching tips"
          onPress={onInfo}
        />
      )}
      <PressableScale
        onPress={onToggleUnilateral}
        accessibilityRole="switch"
        accessibilityState={{ checked: unilateral }}
        accessibilityLabel="Log left and right separately"
        style={[s.row, s.rowDivider]}
      >
        <Ionicons name="swap-horizontal-outline" size={24} color={c.accentFg} style={s.rowIcon} />
        <View style={s.rowText}>
          <Txt variant="bodyStrong">Log left and right separately</Txt>
          <Txt variant="sub" tone="muted">For one-arm and one-leg moves</Txt>
        </View>
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Switch
            value={unilateral}
            trackColor={{ false: c.meterOff, true: c.accent }}
            thumbColor={unilateral ? c.onAccent : c.textMuted}
            ios_backgroundColor={c.meterOff}
          />
        </View>
      </PressableScale>
      <ActionRow
        icon="trash-outline"
        danger
        divider={false}
        title="Remove exercise"
        sub={`Removes it and its ${setCount} set${setCount === 1 ? '' : 's'}. You can undo.`}
        onPress={onRemove}
      />
    </Sheet>
  );
}

// ─── Reps in reserve explainer ─────────────────────────────────────────────────

const RIR_LINES = [
  { value: '0', text: 'Could not do another rep: true failure' },
  { value: '1', text: 'Had 1 rep left in the tank' },
  { value: '2', text: 'Could have done 2 more. A good target when you are starting out' },
  { value: '3+', text: 'Plenty left. Add weight next time' },
];

export function RirSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <Sheet visible={visible} onClose={onClose} title="Reps in reserve">
      <Txt variant="body" style={s.lead}>How many more reps could you have done before failure?</Txt>
      {RIR_LINES.map((l, i) => (
        <View key={l.value} style={[s.row, i < RIR_LINES.length - 1 && s.rowDivider]} accessible accessibilityLabel={`${l.value}: ${l.text}`}>
          <View style={s.code}><Txt variant="numSm">{l.value}</Txt></View>
          <Txt variant="body" style={s.rowText}>{l.text}</Txt>
        </View>
      ))}
      <View style={s.tip}>
        <Ionicons name="bulb-outline" size={20} color={c.accentFg} />
        <Txt variant="sub" tone="muted" style={s.rowText}>
          New to lifting? Aim for 2 to 3 reps in reserve on working sets to build good habits safely.
        </Txt>
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  lead: { marginBottom: space.md },
  row: { minHeight: layout.row, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: c.line },
  rowIcon: { width: 24 },
  rowText: { flex: 1 },
  code: {
    minWidth: minHit, height: 36, borderRadius: radius.sm, paddingHorizontal: space.xs,
    backgroundColor: c.panelHi, alignItems: 'center', justifyContent: 'center',
  },
  codeOn: { backgroundColor: c.accent },
  dangerZone: { marginTop: space.lg, borderTopWidth: 1, borderTopColor: c.line },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, marginTop: space.lg },
}));
