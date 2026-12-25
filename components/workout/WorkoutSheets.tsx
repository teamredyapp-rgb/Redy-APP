/**
 * The logger's bottom sheets: a set's type and delete, a lift's options (one more set,
 * its details, left and right, remove), the workout's name, and what the reps you had left mean.
 * Destructive actions are last, coral, and undoable from the toast once the sheet has closed.
 */

import { useState } from 'react';
import { Switch, View } from 'react-native';

import { Button, Icon, PressableScale, Txt } from '@/components/ui';
import { Big, Row, RowIcon } from '@/components/ui/figures';
import { TextField } from '@/components/ui/forms';
import { Sheet } from '@/components/ui/Sheet';
import type { SetType } from '@/lib/workoutContext';
import { makeStyles, useTheme } from '@/theme';
import { RIR, SET_TYPE_ORDER, SET_TYPES } from './format';

// ─── Set: type and delete ──────────────────────────────────────────────────────

export function SetSheet({
  visible, onClose, setNumber, exerciseName, current, done, onlySet, onSelectType, onEdit, onDelete,
}: {
  visible: boolean;
  onClose: () => void;
  setNumber: number;
  exerciseName: string;
  current: SetType;
  done: boolean;
  /** Deleting the only set removes the exercise too (the workout keeps no empty exercises). */
  onlySet: boolean;
  onSelectType: (t: SetType) => void;
  /** Opens a finished set again. */
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const at = SET_TYPE_ORDER.indexOf(current);
  return (
    <Sheet visible={visible} onClose={onClose} title={`Set ${setNumber}`} sub={exerciseName}>
      {SET_TYPE_ORDER.map((t, i) => {
        const { label, desc, color } = SET_TYPES[t];
        const picked = t === current;
        return (
          <PressableScale
            key={t}
            onPress={() => onSelectType(t)}
            haptic="select"
            accessibilityRole="radio"
            accessibilityState={{ selected: picked, checked: picked }}
            accessibilityLabel={`${label}. ${desc}`}
            style={picked ? s.picked : [s.type, i > 0 && i !== at + 1 && s.line]}
          >
            {!picked && <View style={[s.stripe, { backgroundColor: color(c) }]} />}
            <View style={{ flex: 1 }}>
              <Big size={picked ? 26 : 22} black={picked} color={picked ? '#000000' : undefined}>{label}</Big>
              <Txt variant="sub" tone="muted" style={[{ marginTop: 4 }, picked && { color: '#3A3A40' }]}>{desc}</Txt>
            </View>
            {picked && <Icon name="checkmark" size={22} color="#000000" />}
          </PressableScale>
        );
      })}

      <View style={s.end}>
        {done && <Row first lead={<RowIcon name="create-outline" />} title="Change weight or reps" sub="Opens the set again" onPress={onEdit} />}
        <Row
          first={!done}
          lead={<RowIcon name="trash-outline" />}
          title={onlySet ? 'Delete set and remove lift' : 'Delete set'}
          titleColor={c.danger}
          sub={onlySet ? `The only set, so ${exerciseName} goes too. You can undo it` : 'You can undo it'}
          onPress={onDelete}
        />
      </View>
    </Sheet>
  );
}

// ─── Lift options ──────────────────────────────────────────────────────────────

export function ExerciseSheet({
  visible, onClose, name, setCount, unilateral, onAddSet, onInfo, onToggleUnilateral, onRemove,
}: {
  visible: boolean;
  onClose: () => void;
  name: string;
  setCount: number;
  unilateral: boolean;
  onAddSet: () => void;
  /** Missing for lifts you made yourself: they have no detail page. */
  onInfo?: () => void;
  onToggleUnilateral: () => void;
  onRemove: () => void;
}) {
  const { c } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={name}>
      <Row first lead={<RowIcon name="add" />} title="One more set" sub={`${setCount} ${setCount === 1 ? 'set' : 'sets'} now`} onPress={onAddSet} />
      {onInfo && <Row lead={<RowIcon name="information-circle-outline" />} title="About this lift" sub="Muscles, your best and tips" chevron onPress={onInfo} />}
      <PressableScale
        onPress={onToggleUnilateral}
        haptic="select"
        accessibilityRole="switch"
        accessibilityState={{ checked: unilateral }}
        accessibilityLabel="Log left and right separately"
      >
        <Row
          lead={<RowIcon name="swap-horizontal-outline" />}
          title="Log left and right separately"
          sub="For one-arm and one-leg lifts"
          right={(
            <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <Switch
                value={unilateral}
                trackColor={{ false: c.meterOff, true: c.accent }}
                thumbColor={unilateral ? c.onAccent : c.textMuted}
                ios_backgroundColor={c.meterOff}
              />
            </View>
          )}
        />
      </PressableScale>
      <Row
        lead={<RowIcon name="trash-outline" />}
        title="Remove lift"
        titleColor={c.danger}
        sub={`With its ${setCount === 1 ? 'set' : `${setCount} sets`}. You can undo it`}
        onPress={onRemove}
      />
    </Sheet>
  );
}

// ─── Name ──────────────────────────────────────────────────────────────────────

export function NameSheet({ visible, onClose, initial, onSave }: { visible: boolean; onClose: () => void; initial: string; onSave: (name: string) => void }) {
  const [name, setName] = useState(initial);
  const save = () => onSave(name.trim());
  return (
    <Sheet visible={visible} onClose={onClose} title="Rename" footer={<Button label="Save name" onPress={save} />}>
      <TextField
        label="Workout name" value={name} onChangeText={setName} placeholder="Evening lifts" autoCapitalize="words"
        autoFocus maxLength={60} returnKeyType="done" onSubmitEditing={save}
      />
    </Sheet>
  );
}

// ─── Reps you had left ─────────────────────────────────────────────────────────

const RIR_LINES = [
  { value: 0, text: 'You could not do another rep' },
  { value: 1, text: 'One more was in you' },
  { value: 2, text: 'Two more. A good target when you are starting out' },
  { value: 3, text: 'Plenty left. Add weight next time' },
];

export function RirSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <Sheet visible={visible} onClose={onClose} title="Reps you had left">
      <Txt tone="soft" style={{ marginBottom: 8 }}>How many more could you have done before you had to stop?</Txt>
      {RIR_LINES.map((l, i) => (
        <View key={l.value} style={[s.type, i > 0 && s.line]} accessible accessibilityLabel={`${l.value}: ${l.text}`}>
          <Big size={30} black color={RIR[l.value].color(c)} style={{ width: 36 }}>{l.value === 3 ? '3+' : l.value}</Big>
          <Txt style={{ flex: 1 }}>{l.text}</Txt>
        </View>
      ))}
      <Txt variant="sub" tone="muted" style={{ marginTop: 12 }}>New to lifting? Stop with 2 or 3 left on your working sets while you learn the moves.</Txt>
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  type: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
  line: { borderTopWidth: 1, borderTopColor: c.line },
  stripe: { width: 6, height: 36, borderRadius: 3, marginLeft: 2 },
  picked: {
    flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4, marginHorizontal: -8, paddingVertical: 12, paddingLeft: 16, paddingRight: 16,
    borderRadius: 18, backgroundColor: c.accent,
  },
  end: { borderTopWidth: 1, borderTopColor: c.meterOff, marginTop: 10, paddingTop: 6 },
}));
