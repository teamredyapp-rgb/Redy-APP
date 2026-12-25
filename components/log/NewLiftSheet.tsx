/** "New lift": a lift of your own, from the log menu or from the list of lifts in a workout. */

import { useState } from 'react';
import { View } from 'react-native';

import { BodyThumb } from '@/components/BodyArt';
import { Button, Txt } from '@/components/ui';
import { Chip, ChipWrap, TextField } from '@/components/ui/forms';
import { Sheet } from '@/components/ui/Sheet';
import { MUSCLE_GROUPS, type MuscleGroup } from '@/constants/exercises';
import { useAuth } from '@/lib/authContext';
import { insertCustomExercise } from '@/lib/database';
import { groupLook } from '@/lib/muscles';
import { haptic } from '@/theme';

type Muscle = Exclude<MuscleGroup, 'All'>;
const MUSCLES = MUSCLE_GROUPS.filter((m): m is Muscle => m !== 'All');
const EQUIPMENT = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Kettlebell', 'Resistance Band', 'Other'] as const;

export type SavedLift = Awaited<ReturnType<typeof insertCustomExercise>>;

/** Opens on a new form every time. */
export function NewLiftSheet({ visible, onClose, onCreated, startName = '' }: {
  visible: boolean;
  /** What you searched for and did not find. */
  startName?: string;
  onClose: () => void;
  /** Called with the saved lift, in place of just closing. */
  onCreated?: (lift: SavedLift) => void;
}) {
  const { userId } = useAuth();
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [equipment, setEquipment] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) { setName(startName); setMuscle(null); setEquipment(''); setNotes(''); setError(''); }
  }

  const save = async () => {
    const missing = !name.trim() ? 'Give the lift a name.' : !muscle ? 'Pick a muscle group.' : !equipment ? 'Pick the equipment.' : '';
    if (missing || !muscle || !userId) { setError(missing || 'Sign in to save lifts.'); haptic('warning'); return; }
    setError('');
    setSaving(true);
    try {
      const lift = await insertCustomExercise({
        user_id: userId, name: name.trim(), primary_muscle_group: muscle, equipment_type: equipment, notes: notes.trim(),
      });
      haptic('success');
      if (onCreated) onCreated(lift); else onClose();
    } catch {
      setError("Couldn't save the lift. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="New lift"
      footer={
        <View style={{ gap: 10 }}>
          {!!error && <Txt variant="sub" tone="danger" accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{error}</Txt>}
          <Button label="Save lift" onPress={() => { void save(); }} loading={saving} />
        </View>
      }
    >
      <View style={{ paddingTop: 12 }}>
        <TextField
          label="Name" value={name} onChangeText={t => { setName(t); if (error) setError(''); }}
          placeholder="Cable Y-Raise" autoCapitalize="words" autoCorrect={false} returnKeyType="done"
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginTop: 12, marginBottom: 8 }}>
          <Txt variant="subStrong">Muscle group</Txt>
          {muscle && <BodyThumb look={groupLook(muscle)} size={44} />}
        </View>
        <ChipWrap>
          {MUSCLES.map(m => <Chip key={m} label={m} selected={muscle === m} onPress={() => setMuscle(m)} />)}
        </ChipWrap>
        <Txt variant="subStrong" style={{ marginTop: 14, marginBottom: 7 }}>Equipment</Txt>
        <ChipWrap>
          {EQUIPMENT.map(eq => <Chip key={eq} label={eq} selected={equipment === eq} onPress={() => setEquipment(eq)} />)}
        </ChipWrap>
        <View style={{ height: 14 }} />
        <TextField
          label="Notes" optional value={notes} onChangeText={setNotes}
          placeholder="Elbows soft, squeeze at the top" multiline numberOfLines={3}
          style={{ minHeight: 92, paddingTop: 15, textAlignVertical: 'top' }}
        />
      </View>
    </Sheet>
  );
}
