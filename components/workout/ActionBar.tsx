/**
 * Pinned bottom bar inside the safe area: Add exercise and Finish stay under
 * the thumb however long the workout gets. Finish is the screen's one primary;
 * on an empty workout, adding an exercise is the thing to do, so it leads.
 */

import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { layout, makeStyles, space } from '@/theme';

export function ActionBar({
  empty, saving, onAdd, onFinish,
}: { empty: boolean; saving: boolean; onAdd: () => void; onFinish: () => void }) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, space.sm) + space.sm }]}>
      <Button
        label="Add exercise"
        icon="add"
        variant={empty ? 'primary' : 'secondary'}
        haptic="select"
        onPress={onAdd}
        style={s.btn}
      />
      <Button
        label={empty ? 'End workout' : 'Finish'}
        icon={empty ? undefined : 'checkmark'}
        variant={empty ? 'outline' : 'primary'}
        haptic="select"
        loading={saving}
        onPress={onFinish}
        accessibilityLabel={empty ? 'End workout' : 'Finish and save workout'}
        style={s.btn}
      />
    </View>
  );
}

const useStyles = makeStyles(c => ({
  bar: {
    flexDirection: 'row', gap: space.sm,
    paddingHorizontal: layout.screenPad, paddingTop: space.sm,
    borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.bg,
  },
  // Sized by their labels, then sharing what is left, so neither label gets cut
  btn: { flexGrow: 1, flexShrink: 1 },
}));
