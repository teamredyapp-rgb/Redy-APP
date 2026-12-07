import { InputAccessoryView, Keyboard, Platform, View } from 'react-native';

import { PressableScale, Txt } from '@/components/ui';
import { minHit, space, useTheme } from '@/theme';

/**
 * iPhone number pads have no Return/Done key, so the keyboard can't be closed.
 * Give number inputs `inputAccessoryViewID={DONE_BAR_ID}` and render
 * <KeyboardDoneBar /> once in the same screen (or inside the same Modal) to show
 * a "Done" bar above the keypad. Android keypads have their own close key.
 */
export const DONE_BAR_ID = 'redy-keyboard-done';

export function KeyboardDoneBar() {
  const { c } = useTheme();
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={DONE_BAR_ID}>
      <View
        style={{
          flexDirection: 'row', justifyContent: 'flex-end',
          paddingHorizontal: space.sm,
          backgroundColor: c.panel,
          borderTopWidth: 1, borderTopColor: c.line,
        }}
      >
        <PressableScale
          onPress={() => Keyboard.dismiss()}
          accessibilityLabel="Close keyboard"
          style={{ minHeight: minHit, minWidth: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md }}
        >
          <Txt variant="bodyStrong" tone="accent">Done</Txt>
        </PressableScale>
      </View>
    </InputAccessoryView>
  );
}
