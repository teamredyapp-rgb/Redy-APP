/**
 * Pinned glass dock, where the tab bar sits on the tab screens: Add exercise
 * and Finish stay under the thumb however long the workout gets. Finish is the
 * screen's one primary; on an empty workout, adding an exercise is the thing
 * to do, so it leads.
 */

import { View } from 'react-native';

import { Button } from '@/components/ui';
import { GlassFill } from '@/components/ui/Glass';
import { TAB_BAR_SIDE, useTabBarBottom } from '@/components/ui/useTabBarSpace';
import { layout, makeStyles, radius, space } from '@/theme';

export function ActionBar({
  empty, saving, onAdd, onFinish,
}: { empty: boolean; saving: boolean; onAdd: () => void; onFinish: () => void }) {
  const s = useStyles();
  const bottom = useTabBarBottom();
  return (
    <View style={[s.bar, { marginBottom: bottom }]}>
      <GlassFill kind="bar" radius={layout.tabRow / 2} />
      <Button
        label="Add exercise"
        icon="add"
        size="md"
        variant={empty ? 'primary' : 'secondary'}
        haptic="select"
        onPress={onAdd}
        style={s.btn}
      />
      <Button
        label={empty ? 'End workout' : 'Finish'}
        icon={empty ? undefined : 'checkmark'}
        size="md"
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

const useStyles = makeStyles(() => ({
  bar: {
    flexDirection: 'row', gap: space.sm, padding: space.sm,
    marginHorizontal: TAB_BAR_SIDE, marginTop: space.sm, borderRadius: layout.tabRow / 2,
  },
  // Sized by their labels, then sharing what is left, so neither label gets cut
  btn: { flexGrow: 1, flexShrink: 1, borderRadius: radius.pill },
}));
