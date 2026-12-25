/**
 * A workout card, opened: every lift with the numbers to beat, Start, and the
 * way to change it. Editing a starter kit saves a copy of your own.
 */

import { useRef, useState } from 'react';
import { Modal, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { LiftPicker, type PickedLift } from '@/components/lifts/LiftPicker';
import { Button, Icon, IconButton, PressableScale, Txt } from '@/components/ui';
import { BigName, ColourKey, Num, Row, SetFigure } from '@/components/ui/figures';
import { FullSheet, type PageArt } from '@/components/ui/FullSheet';
import { listEnter, listExit, listLayout } from '@/components/workout/layout';
import { nameSize, planLine } from '@/components/WorkoutCard';
import { workoutLook } from '@/lib/muscles';
import type { Plan, PlanLift } from '@/lib/plans';
import { bigType, haptic, layout, makeStyles, radius, space, useTheme } from '@/theme';
import { hasDetailPage, plural } from './format';

const ART: Omit<PageArt, 'look'> = { width: 440, top: -16, fade: [[0.22, 0], [0.38, 0.8], [0.45, 1]] };
/** The violet of a muscle that helps, as it looks on the body. */
const HELP = '#8F70FF';

export interface WorkoutEdit { name: string; lifts: PlanLift[] }

const setsText = (lift: PlanLift) => {
  const sets = lift.last?.sets || lift.sets;
  return sets ? plural(sets, 'set') : 'Not done yet';
};

export function OpenCard({ plan, visible, editing, onEditing, onClose, onStart, onInvite, onOpenLift, onDelete, onSave }: {
  plan: Plan;
  visible: boolean;
  editing: boolean;
  onEditing: (on: boolean) => void;
  onClose: () => void;
  onStart: () => void;
  onInvite: () => void;
  onOpenLift: (exerciseId: string) => void;
  /** Only your own workouts can be deleted, not the starter kits. */
  onDelete?: () => void;
  /** Rejects when it could not be saved. */
  onSave: (edit: WorkoutEdit) => Promise<void>;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const [name, setName] = useState(plan.name);
  const [lifts, setLifts] = useState(plan.lifts);
  const [picking, setPicking] = useState(false);
  /** Counts the times the list of lifts was opened, so it knows what was added this time. */
  const [visit, setVisit] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [textWidth, setTextWidth] = useState(0);

  // Each time editing starts it starts from what is saved
  const draftOf = editing && visible ? plan.id : null;
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== draftOf) {
    setDraft(draftOf);
    if (draftOf) { setName(plan.name); setLifts(plan.lifts); setError(''); }
  }

  /** Lifts added so far, so the same lift can be in a workout twice. */
  const added = useRef(0);

  const addedNow = lifts.filter(l => l.key.startsWith(`new-${visit}-`));
  const onPick = (lift: PickedLift) => {
    const again = addedNow.find(l => l.exId === lift.id);
    if (again) { setLifts(list => list.filter(l => l.key !== again.key)); return; }
    const key = `new-${visit}-${++added.current}`;
    setLifts(list => [...list, { key, exId: lift.id, name: lift.name, muscle: lift.muscle }]);
  };

  const look = editing ? workoutLook(name, lifts) : plan.look;
  const isKit = plan.source.kind === 'kit';

  const move = (from: number) => {
    haptic('select');
    setLifts(list => { const next = [...list]; next.splice(from - 1, 0, ...next.splice(from, 1)); return next; });
  };

  const save = async () => {
    if (!name.trim()) { setError('Give the workout a name.'); haptic('warning'); return; }
    if (lifts.length === 0) { setError('Add at least one lift.'); haptic('warning'); return; }
    setError('');
    setSaving(true);
    try {
      await onSave({ name: name.trim(), lifts });
      haptic('success');
    } catch {
      setError("Couldn't save your changes. Check your connection and try again.");
      haptic('warning');
    } finally {
      setSaving(false);
    }
  };

  const key = [
    ...(look.mainWords ? [{ color: c.accent, label: look.mainWords }] : []),
    ...(look.helpWords ? [{ color: HELP, label: `${look.helpWords} help` }] : []),
  ];

  return (
    <FullSheet
      visible={visible}
      onClose={editing ? () => onEditing(false) : onClose}
      closeLabel={editing ? 'Stop editing' : 'Close'}
      art={{ ...ART, look }}
      fromTop={150}
      toBottom
      actions={!editing && (
        <>
          <IconButton icon="create-outline" label={`Edit ${plan.name}`} haptic="light" onPress={() => onEditing(true)} />
          {onDelete && <IconButton icon="trash-outline" label={`Delete ${plan.name}`} haptic="medium" onPress={onDelete} />}
        </>
      )}
      footer={editing ? (
        <View style={{ gap: 10 }}>
          {!!error && <Txt variant="sub" tone="danger" accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{error}</Txt>}
          <Button label={isKit ? 'Save as my workout' : 'Save workout'} loading={saving} haptic={null} onPress={() => void save()} />
        </View>
      ) : (
        <View style={s.foot}>
          <Button label="Start" icon="play" haptic={null} onPress={onStart} accessibilityLabel={`Start ${plan.name}`} style={{ flex: 1 }} />
          <PressableScale onPress={onInvite} accessibilityLabel="Invite a partner" accessibilityHint="Opens Link Up" style={s.invite}>
            <Icon name="person-add-outline" size={24} color={c.violet} />
          </PressableScale>
        </View>
      )}
    >
      <View onLayout={e => setTextWidth(e.nativeEvent.layout.width)}>
        {editing ? (
          <TextInput
            value={name}
            onChangeText={setName}
            accessibilityLabel="Workout name"
            placeholder="Workout name"
            placeholderTextColor={c.textMuted}
            selectionColor={c.accentFg}
            maxLength={60}
            maxFontSizeMultiplier={1.2}
            returnKeyType="done"
            autoCorrect={false}
            style={[s.nameField, { fontSize: nameSize(name || 'Workout name', 44, textWidth || 320) }]}
          />
        ) : (
          <BigName size={nameSize(plan.name, 76, textWidth || 340)}>{plan.name}</BigName>
        )}
      </View>

      {editing
        ? <Txt variant="sub" tone="soft" style={s.line}>{isKit ? 'This saves a copy of your own. The starter kit stays as it is.' : 'Rename it, reorder it, add or remove lifts.'}</Txt>
        : <Txt variant="sub" tone="soft" style={s.line}>{planLine(plan)}</Txt>}
      <View style={{ marginBottom: 6 }}><ColourKey items={key} /></View>

      {!editing && plan.lifts.length === 0 && (
        <Txt variant="sub" tone="muted" style={{ paddingVertical: space.md }}>No lifts saved in this workout yet. Add them as you go.</Txt>
      )}
      {!editing && plan.lifts.map((lift, i) => (
        <Row
          key={lift.key}
          first={i === 0}
          big
          minHeight={55}
          pad={5}
          title={lift.name}
          sub={setsText(lift)}
          whole
          right={lift.last && parseInt(lift.last.reps, 10) > 0
            ? parseFloat(lift.last.weight) > 0
              ? <SetFigure weight={lift.last.weight} reps={lift.last.reps} />
              : <Num value={lift.last.reps} unit={lift.last.reps === '1' ? 'rep' : 'reps'} />
            : <Txt variant="numSm" tone="muted">New for you</Txt>}
          onPress={hasDetailPage(lift.exId) ? () => onOpenLift(lift.exId) : undefined}
          accessibilityLabel={`${lift.name}. ${setsText(lift)}${lift.last ? `, ${lift.last.weight} pounds for ${lift.last.reps} reps last time` : ''}`}
          accessibilityHint="Opens the lift's details"
        />
      ))}

      {editing && (
        <>
          {lifts.map((lift, i) => (
            <Animated.View key={lift.key} entering={listEnter} exiting={listExit} layout={listLayout}>
              <Row
                first={i === 0}
                big
                minHeight={55}
                pad={5}
                title={lift.name}
                sub={lift.muscle}
                right={(
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {i > 0 && <IconButton icon="arrow-up" label={`Move ${lift.name} up`} onPress={() => move(i)} />}
                    <IconButton icon="close" label={`Remove ${lift.name}`} haptic="light" onPress={() => setLifts(list => list.filter(l => l.key !== lift.key))} />
                  </View>
                )}
              />
            </Animated.View>
          ))}
          <Button label="Add a lift" icon="add" variant="secondary" onPress={() => { setVisit(v => v + 1); setPicking(true); }} style={{ marginTop: 12, marginHorizontal: layout.dockPad - layout.screenPad }} />
        </>
      )}

      <Modal visible={picking} animationType="slide" onRequestClose={() => setPicking(false)} statusBarTranslucent>
        <LiftPicker
          inModal
          addedIds={addedNow.map(l => l.exId)}
          onToggle={onPick}
          onBack={() => setPicking(false)}
          onDone={() => setPicking(false)}
        />
      </Modal>
    </FullSheet>
  );
}

const useStyles = makeStyles(c => ({
  line: { fontSize: 16, lineHeight: 22, marginVertical: 8 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  invite: {
    width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.violetDeep, borderWidth: 1.5, borderColor: c.violet, boxShadow: 'inset 0px 1.5px 0px rgba(255,255,255,0.14)',
  },
  nameField: {
    ...bigType(44, { black: true }), marginVertical: 0, lineHeight: undefined, color: c.text, minHeight: 68, paddingHorizontal: 14, paddingVertical: 6,
    marginHorizontal: layout.dockPad - layout.screenPad, borderRadius: radius.md, borderWidth: 1.5, borderColor: c.panelHiBorder, backgroundColor: c.field,
  },
}));
