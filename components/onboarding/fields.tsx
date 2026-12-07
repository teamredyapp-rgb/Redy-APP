/**
 * Onboarding inputs: a number field with its unit beside it, and a large
 * selectable row for single-choice questions (goal, activity level).
 */

import { Ionicons } from '@expo/vector-icons';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { DONE_BAR_ID } from '@/components/KeyboardDoneBar';
import { PressableScale, Txt, type IconName } from '@/components/ui';
import { makeStyles, radius, space, type, useTheme } from '@/theme';

// ─── Number field ──────────────────────────────────────────────────────────────

export function NumberField({
  label, hideLabel, value, onChangeText, unit, unitSpoken, keyboardType = 'decimal-pad', optional, hint, error, placeholder, onBlur, style,
}: {
  label: string;
  /** For fields that share one visible label (feet and inches); still read by screen readers. */
  hideLabel?: boolean;
  value: string;
  onChangeText: (v: string) => void;
  /** Shown beside the field, e.g. "lbs". */
  unit: string;
  /** Read by screen readers when the shown unit is an abbreviation. */
  unitSpoken?: string;
  keyboardType?: 'decimal-pad' | 'number-pad';
  optional?: boolean;
  hint?: string;
  error?: string | null;
  placeholder?: string;
  onBlur?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const borderColor = error ? c.danger : focused ? c.accentFg : c.border;

  return (
    <View style={[s.field, style]}>
      {!hideLabel && (
        <Txt variant="subStrong">
          {label}{optional && <Txt variant="sub" tone="muted">  optional</Txt>}
        </Txt>
      )}
      {/* The whole box focuses the input, including the unit text. */}
      <Pressable onPress={() => input.current?.focus()} accessible={false} style={[s.box, { borderColor }]}>
        <TextInput
          ref={input}
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          inputAccessoryViewID={DONE_BAR_ID}
          returnKeyType="done"
          placeholder={placeholder}
          placeholderTextColor={c.textMuted}
          selectionColor={c.accentFg}
          maxLength={6}
          accessibilityLabel={`${label} in ${unitSpoken ?? unit}${optional ? ', optional' : ''}`}
          accessibilityHint={error ?? hint}
          onFocus={() => setFocused(true)}
          onBlur={() => { setFocused(false); onBlur?.(); }}
          style={s.input}
        />
        <Txt variant="sub" tone="muted">{unit}</Txt>
      </Pressable>
      {!!error && (
        <View style={s.message} accessibilityLiveRegion="polite">
          <Ionicons name="alert-circle-outline" size={16} color={c.danger} />
          <Txt variant="caption" tone="danger" style={s.messageText}>{error}</Txt>
        </View>
      )}
      {!error && !!hint && <Txt variant="caption" tone="muted">{hint}</Txt>}
    </View>
  );
}

// ─── Choice row ────────────────────────────────────────────────────────────────

/**
 * One option of a single-choice question. Selected rows change three ways:
 * lime outline, filled icon and a check mark, so colour is never the only cue.
 */
export function ChoiceRow({
  title, sub, icon, iconSelected, selected, onPress,
}: {
  title: string;
  sub?: string;
  icon?: IconName;
  iconSelected?: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected }}
      accessibilityLabel={sub ? `${title}. ${sub}` : title}
      style={[s.choice, selected && s.choiceOn]}
    >
      {icon && (
        <Ionicons
          name={selected && iconSelected ? iconSelected : icon}
          size={24}
          color={selected ? c.accentFg : c.textMuted}
        />
      )}
      <View style={s.choiceText}>
        <Txt variant="bodyStrong">{title}</Txt>
        {!!sub && <Txt variant="sub" tone="muted">{sub}</Txt>}
      </View>
      <Ionicons
        name={selected ? 'checkmark-circle' : 'ellipse-outline'}
        size={24}
        color={selected ? c.accentFg : c.border}
      />
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  field: { gap: space.sm },
  box: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: c.panelHi,
  },
  input: { ...type.num, flex: 1, minHeight: 52, padding: 0, color: c.text },
  message: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  messageText: { flex: 1 },

  choice: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.panel,
  },
  choiceOn: { borderColor: c.accentFg, backgroundColor: c.panelHi },
  choiceText: { flex: 1, gap: 2 },
}));
