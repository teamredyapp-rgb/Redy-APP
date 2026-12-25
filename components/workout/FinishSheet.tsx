/** "Finish?": what gets saved and what doesn't. A save that fails says so here, and nothing is lost. */

import { useState } from 'react';
import { View } from 'react-native';

import { plural } from '@/components/train/format';
import { Button, Txt } from '@/components/ui';
import { TextField } from '@/components/ui/forms';
import { Sheet } from '@/components/ui/Sheet';
import { SetBars } from './WorkoutHead';

export function FinishSheet({ visible, onClose, done, total, saving, failed, askName, onSave, onEnd }: {
  visible: boolean;
  onClose: () => void;
  done: number;
  total: number;
  saving: boolean;
  failed: boolean;
  /** The workout has no name yet: ask for one, and save it without if there is none. */
  askName: boolean;
  onSave: (name: string) => void;
  /** Ends a workout with nothing in it. */
  onEnd: () => void;
}) {
  const [name, setName] = useState('');
  const left = total - done;
  if (done === 0) {
    return (
      <Sheet
        visible={visible}
        onClose={onClose}
        title="End it here?"
        footer={(
          <View style={{ gap: 10 }}>
            <Button label="Keep going" onPress={onClose} />
            <Button label="End workout" variant="danger" onPress={onEnd} />
          </View>
        )}
      >
        <Txt tone="soft" style={{ lineHeight: 24, marginBottom: 6 }}>You have not logged a set yet, so there is nothing to save.</Txt>
      </Sheet>
    );
  }
  return (
    <Sheet
      visible={visible}
      onClose={saving ? () => {} : onClose}
      title={failed ? "Couldn't save it" : 'Finish?'}
      footer={(
        <View style={{ gap: 10 }}>
          <Button label={failed ? 'Try again' : 'Save and finish'} loading={saving} onPress={() => onSave(name)} />
          <Button label="Keep going" variant="secondary" disabled={saving} onPress={onClose} />
        </View>
      )}
    >
      <Txt tone="soft" accessibilityLiveRegion="polite" style={{ lineHeight: 24, marginBottom: 6 }}>
        {failed
          ? 'Check your connection and try again. Your workout stays on this phone until it saves.'
          : left === 0
            ? `You have done ${total === 1 ? 'your set' : `all ${total} sets`}.`
            : `You have done ${done} of ${plural(total, 'set')}. The other ${left === 1 ? 'one' : left} will not be saved.`}
      </Txt>
      <View style={{ marginTop: 14, marginBottom: 6 }}><SetBars done={done} total={total} height={12} gap={4} /></View>
      {askName && !failed && (
        <View style={{ marginTop: 14 }}>
          <TextField
            label="Workout name" optional value={name} onChangeText={setName} placeholder="Evening lifts"
            autoCapitalize="words" returnKeyType="done" maxLength={60}
          />
        </View>
      )}
    </Sheet>
  );
}
