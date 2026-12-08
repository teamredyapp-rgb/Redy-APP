/**
 * The food search field: magnifier, input, spinner while searching, a clear
 * button, and Cancel while search is in use.
 */

import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentRef, type Ref } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { PressableScale, Txt } from '@/components/ui';
import { makeStyles, minHit, radius, space, spring, type, useTheme } from '@/theme';

const layoutSpring = LinearTransition.springify().duration(spring.snappy.duration).dampingRatio(1);

export function SearchBar({
  inputRef, value, onChangeText, onFocus, onBlur, active, loading, onCancel,
}: {
  inputRef: Ref<ComponentRef<typeof TextInput>>;
  value: string;
  onChangeText: (t: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  /** Search is in use (focused or has text): show Cancel. */
  active: boolean;
  loading: boolean;
  onCancel: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const [focused, setFocused] = useState(false);

  return (
    <View style={s.row}>
      <Animated.View layout={layoutSpring} style={[s.field, focused && s.fieldFocused]}>
        <Ionicons name="search-outline" size={20} color={c.textMuted} />
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => { setFocused(true); onFocus(); }}
          onBlur={() => { setFocused(false); onBlur(); }}
          placeholder="Search foods or brands"
          placeholderTextColor={c.textMuted}
          selectionColor={c.accentFg}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          accessibilityLabel="Search foods or brands"
          maxFontSizeMultiplier={1.5}
          style={s.input}
        />
        {loading ? (
          <ActivityIndicator size="small" color={c.accentFg} accessibilityLabel="Searching" />
        ) : value.length > 0 ? (
          <PressableScale onPress={() => onChangeText('')} accessibilityLabel="Clear search" hitSlop={space.sm} style={s.clear}>
            <Ionicons name="close-circle" size={20} color={c.textMuted} />
          </PressableScale>
        ) : null}
      </Animated.View>
      {active && (
        <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)}>
          <PressableScale onPress={onCancel} accessibilityLabel="Cancel search" style={s.cancel}>
            <Txt variant="subStrong" tone="accent">Cancel</Txt>
          </PressableScale>
        </Animated.View>
      )}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  field: {
    flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.sm,
    paddingLeft: space.md, paddingRight: space.xs,
    borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.panelHi,
  },
  fieldFocused: { borderColor: c.accentFg },
  input: { ...type.body, flex: 1, minHeight: 50, color: c.text, paddingVertical: 0 },
  clear: { width: minHit - space.sm, height: minHit, alignItems: 'center', justifyContent: 'center' },
  cancel: { minHeight: minHit, minWidth: minHit, paddingHorizontal: space.sm, alignItems: 'center', justifyContent: 'center' },
}));
