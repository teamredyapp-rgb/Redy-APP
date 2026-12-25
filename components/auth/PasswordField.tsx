/**
 * Password input that matches the shared TextField, with the show / hide
 * button inside the field (a full-size touch target), an inline error that
 * animates in and is announced, and the length meter used on sign-up and reset.
 */

import { Icon } from '@/components/ui/Icon';
import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import Animated from 'react-native-reanimated';

import { IconButton, Meter, Txt } from '@/components/ui';
import { font, layout, radius, space, type, useTheme } from '@/theme';
import { fadeIn, fadeOut, settle } from './motion';

type InputRef = ComponentRef<typeof TextInput>;

export function PasswordField({
  label, error, ref, ...input
}: Omit<TextInputProps, 'ref' | 'secureTextEntry' | 'style'> & {
  label: string;
  error?: string;
  ref?: Ref<InputRef>;
}) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.wrap}>
      <Txt variant="subStrong">{label}</Txt>
      <View
        style={[styles.box, {
          borderColor: error ? c.danger : focused ? c.text : c.panelHiBorder,
          backgroundColor: c.field,
        }]}
      >
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={c.placeholder}
          selectionColor={c.accentFg}
          autoCapitalize="none"
          autoCorrect={false}
          {...input}
          secureTextEntry={!visible}
          onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
          style={[type.body, !!input.value && { fontFamily: font.semibold }, styles.input, { color: c.text }]}
        />
        <IconButton
          icon={visible ? 'eye-off-outline' : 'eye-outline'}
          label={visible ? 'Hide password' : 'Show password'}
          tone="muted"
          filled={false}
          onPress={() => setVisible(v => !v)}
        />
      </View>
      {!!error && (
        <Animated.View entering={fadeIn} exiting={fadeOut} accessibilityLiveRegion="polite" style={styles.error}>
          <Icon name="alert-circle-outline" size={18} color={c.danger} />
          <Txt variant="caption" tone="danger">{error}</Txt>
        </Animated.View>
      )}
    </View>
  );
}

/**
 * How close the password is to the 8-character minimum, as four segments and
 * a word. The segments fill on a spring as the person types.
 */
export function StrengthMeter({ password }: { password: string }) {
  const len = password.length;
  const label = len < 4 ? 'Weak' : len < 8 ? 'Almost there' : 'Strong';
  return (
    <Animated.View entering={fadeIn} exiting={fadeOut} layout={settle} style={styles.meterRow}>
      <View style={styles.meter}>
        <Meter value={Math.min(4, Math.floor(len / 2)) / 4} segments={4} label={`Password strength: ${label}`} />
      </View>
      <Txt variant="caption" tone={len >= 8 ? 'accent' : 'muted'} importantForAccessibility="no" accessibilityElementsHidden>
        {label}
      </Txt>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  box: {
    flexDirection: 'row', alignItems: 'center',
    minHeight: layout.field, borderRadius: radius.md, borderWidth: 1.5,
    paddingLeft: space.lg, paddingRight: space.xs,
  },
  input: { flex: 1, minWidth: 0, minHeight: 50, paddingVertical: space.md, paddingHorizontal: 0 },
  error: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  meterRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: 10 },
  meter: { flex: 1 },
});
