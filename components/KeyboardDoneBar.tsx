import { InputAccessoryView, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

/**
 * iPhone number pads have no Return/Done key, so the keyboard can't be closed.
 * Give number inputs `inputAccessoryViewID={DONE_BAR_ID}` and render
 * <KeyboardDoneBar /> once in the same screen (or inside the same Modal) to show
 * a "Done" bar above the keypad. Android keypads have their own close key.
 */
export const DONE_BAR_ID = 'redy-keyboard-done';

export function KeyboardDoneBar() {
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={DONE_BAR_ID}>
      <View style={styles.bar}>
        <Pressable
          onPress={() => Keyboard.dismiss()}
          hitSlop={10}
          style={({ pressed }) => pressed && { opacity: 0.6 }}
          accessibilityRole="button"
          accessibilityLabel="Close keyboard"
        >
          <Text style={styles.done}>Done</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', justifyContent: 'flex-end',
    paddingHorizontal: 16, paddingVertical: 10,
    backgroundColor: '#141b2e',
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.12)',
  },
  done: { fontSize: 16, fontWeight: '700', color: '#4a90e2' },
});
