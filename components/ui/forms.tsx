/**
 * Volt form controls: chips, text fields and the stepper slider.
 * All of them are full-size touch targets and work one-handed.
 */

import { useState, type ReactNode } from 'react';
import { TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { font, haptic, minHit, radius, space, type, useTheme } from '@/theme';
import { IconButton, PressableScale, Txt } from './index';

// ─── Chip ──────────────────────────────────────────────────────────────────────

/** A selectable pill. Selected chips change fill, text colour and weight. */
export function Chip({
  label, selected, onPress, style,
}: { label: string; selected: boolean; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={[{
        minHeight: minHit,
        paddingHorizontal: space.lg,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: selected ? c.accentBorder : c.border,
        backgroundColor: selected ? c.accent : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }, style]}
    >
      <Txt variant={selected ? 'subStrong' : 'sub'} tone={selected ? 'onAccent' : 'text'}>{label}</Txt>
    </PressableScale>
  );
}

/** Chips that wrap onto new lines instead of scrolling sideways. */
export function ChipWrap({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{children}</View>;
}

// ─── Text field ────────────────────────────────────────────────────────────────

export function TextField({
  label, optional, error, style, ...input
}: TextInputProps & { label: string; optional?: boolean; error?: string }) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.sm }}>
      <Txt variant="subStrong">
        {label}{optional && <Txt variant="sub" tone="muted">  optional</Txt>}
      </Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.textMuted}
        selectionColor={c.accentFg}
        {...input}
        onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
        style={[type.body, {
          minHeight: 52,
          paddingHorizontal: space.lg,
          paddingVertical: space.md,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: error ? c.danger : focused ? c.accentFg : c.border,
          backgroundColor: c.panelHi,
          color: c.text,
        }, style]}
      />
      {!!error && <Txt variant="caption" tone="danger">{error}</Txt>}
    </View>
  );
}

// ─── Stepper slider ────────────────────────────────────────────────────────────

/**
 * A whole-number slider with minus and plus buttons either side, so a value can
 * be dragged roughly and then nudged exactly. The drag area is a full-height
 * touch target, not just the thin track.
 */
export function StepSlider({
  label, value, min, max, onChange, unit = '',
}: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; unit?: string }) {
  const { c } = useTheme();
  const [width, setWidth] = useState(1);
  const pct = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const set = (v: number) => {
    const next = Math.max(min, Math.min(max, Math.round(v)));
    if (next !== value) { haptic('select'); onChange(next); }
  };
  const fromX = (x: number) => set(min + (Math.max(0, Math.min(x, width)) / width) * (max - min));

  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Txt variant="bodyStrong">{label}</Txt>
        <Txt variant="num" tone="accent">{value}{unit}</Txt>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <IconButton icon="remove" label={`Lower ${label}`} onPress={() => set(value - 1)} />
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min, max, now: value }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
          onLayout={(e) => setWidth(Math.max(1, e.nativeEvent.layout.width))}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(e) => fromX(e.nativeEvent.locationX)}
          onResponderMove={(e) => fromX(e.nativeEvent.locationX)}
          style={{ flex: 1, height: minHit, justifyContent: 'center' }}
        >
          <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: c.meterOff }}>
            <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 3, backgroundColor: c.meterOn }} />
          </View>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute', left: `${pct * 100}%`, marginLeft: -11,
              width: 22, height: 22, borderRadius: 11,
              backgroundColor: c.meterOn, borderWidth: 3, borderColor: c.panel,
            }}
          />
        </View>
        <IconButton icon="add" label={`Raise ${label}`} onPress={() => set(value + 1)} />
      </View>
    </View>
  );
}

/** Large centred number entry, for a single value such as body weight. */
export function BigNumberField({
  value, onChangeText, unit, label, ...input
}: TextInputProps & { unit: string; label: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: space.sm }}>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder="0"
        placeholderTextColor={c.textMuted}
        selectionColor={c.accentFg}
        keyboardType="decimal-pad"
        {...input}
        style={{
          fontFamily: font.monoMedium, fontSize: 64, lineHeight: 76,
          color: c.text, minWidth: 150, minHeight: 80, textAlign: 'center', padding: 0,
        }}
      />
      <Txt variant="heading" tone="muted">{unit}</Txt>
    </View>
  );
}
