/**
 * Form controls: chips, text fields and rows of cells.
 * All of them are full-size touch targets and work one-handed.
 */

import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { font, haptic, layout, minHit, radius, space, type, useTheme } from '@/theme';
import { Big, Unit } from './figures';
import { PressableScale, Txt } from './index';

// ─── Chip ──────────────────────────────────────────────────────────────────────

/** A selectable pill. The picked one turns white with dark text. */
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
        paddingHorizontal: 13,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: selected ? c.selected : c.panelHiBorder,
        backgroundColor: selected ? c.selected : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }, style]}
    >
      <Txt variant="subStrong" tone={selected ? 'onAccent' : 'soft'}>{label}</Txt>
    </PressableScale>
  );
}

/** Chips that wrap onto new lines instead of scrolling sideways. */
export function ChipWrap({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{children}</View>;
}

// ─── Text field ────────────────────────────────────────────────────────────────

export function TextField({
  label, optional, error, style, ref, ...input
}: Omit<TextInputProps, 'ref'> & { label: string; optional?: boolean; error?: string; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
        <Txt variant="subStrong">{label}</Txt>
        {optional && <Txt variant="numSm" tone="muted">Optional</Txt>}
      </View>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={c.placeholder}
        selectionColor={c.accentFg}
        {...input}
        onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
        style={[type.body, !!input.value && { fontFamily: font.semibold }, {
          minHeight: layout.field,
          paddingHorizontal: space.lg,
          paddingVertical: space.md,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: error ? c.danger : focused ? c.text : c.panelHiBorder,
          backgroundColor: c.field,
          color: c.text,
        }, style]}
      />
      {!!error && <Txt variant="caption" tone="danger">{error}</Txt>}
    </View>
  );
}

// ─── Cells ─────────────────────────────────────────────────────────────────────

/**
 * A whole number picked on a row of cells: tap one, or slide along them.
 * The touch area is taller than the cells.
 */
export function CellPicker({
  label, value, min, cells, onChange, unit, color,
}: { label: string; value: number; min: number; cells: number; onChange: (v: number) => void; unit: string; color: string }) {
  const { c } = useTheme();
  const [width, setWidth] = useState(1);
  const set = (v: number) => {
    const next = Math.max(min, Math.min(cells, v));
    if (next !== value) { haptic('select'); onChange(next); }
  };
  // Sliding past the left end empties the row, where zero is allowed
  const fromX = (x: number) => set(x < 3 ? 0 : Math.ceil((x / width) * cells));

  return (
    <View style={{ paddingTop: 12, paddingBottom: 1 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
        <Txt variant="bodyStrong">{label}</Txt>
        <Big size={40} black line={0.8} color={color}>{value}<Unit>{unit}</Unit></Big>
      </View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max: cells, now: value, text: `${value} ${unit}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        onLayout={(e) => setWidth(Math.max(1, e.nativeEvent.layout.width))}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => fromX(e.nativeEvent.locationX)}
        onResponderMove={(e) => fromX(e.nativeEvent.locationX)}
        style={{ flexDirection: 'row', gap: 4, paddingVertical: 5 }}
      >
        {Array.from({ length: cells }, (_, i) => (
          <View key={i} pointerEvents="none" style={{ flex: 1, height: 34, borderRadius: 7, backgroundColor: i < value ? color : c.cellOff }} />
        ))}
      </View>
    </View>
  );
}
