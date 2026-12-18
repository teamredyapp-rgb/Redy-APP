/**
 * Volt building blocks shared by every screen: text, pressables, buttons,
 * panels, the segmented meter and list rows.
 */

import { Ionicons } from '@expo/vector-icons';
import { useEffect, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

import {
  haptic as fireHaptic,
  layout,
  minHit,
  radius,
  space,
  spring,
  type,
  useTheme,
  type Haptic,
  type Palette,
  type TypeVariant,
} from '@/theme';

import { GlassFill } from './Glass';

export type IconName =React.ComponentProps<typeof Ionicons>['name'];
export type Tone = 'text' | 'muted' | 'accent' | 'onAccent' | 'danger' | 'warn';

export function toneColor(c: Palette, tone: Tone): string {
  switch (tone) {
    case 'muted': return c.textMuted;
    case 'accent': return c.accentFg;
    case 'onAccent': return c.onAccent;
    case 'danger': return c.danger;
    case 'warn': return c.warn;
    default: return c.text;
  }
}

// ─── Text ──────────────────────────────────────────────────────────────────────

export function Txt({
  variant = 'body', tone = 'text', style, ...rest
}: TextProps & { variant?: TypeVariant; tone?: Tone }) {
  const { c } = useTheme();
  return <Text maxFontSizeMultiplier={2} {...rest} style={[type[variant], { color: toneColor(c, tone) }, style]} />;
}

/** Small muted label above a section or a screen title. */
export function SectionLabel({ children, style }: { children: ReactNode; style?: TextProps['style'] }) {
  return <Txt variant="label" tone="muted" style={style}>{children}</Txt>;
}

// ─── Pressable with a pressed state ────────────────────────────────────────────

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * The base for anything tappable. Shrinks slightly and dims while pressed so
 * every tap gets an immediate response.
 */
export function PressableScale({
  haptic, onPress, style, children, disabled, ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  haptic?: Haptic;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const pressed = useSharedValue(0);
  const anim = useAnimatedStyle(() => ({
    opacity: 1 - 0.18 * pressed.get(),
    transform: [{ scale: 1 - 0.03 * pressed.get() }],
  }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled, ...rest.accessibilityState }}
      onPressIn={(e) => { pressed.set(withSpring(1, spring.snappy)); rest.onPressIn?.(e); }}
      onPressOut={(e) => { pressed.set(withSpring(0, spring.snappy)); rest.onPressOut?.(e); }}
      onPress={(e: GestureResponderEvent) => { if (haptic) fireHaptic(haptic); onPress?.(e); }}
      style={[style, anim]}
    >
      {children}
    </AnimatedPressable>
  );
}

// ─── Buttons ───────────────────────────────────────────────────────────────────

export function Button({
  label, onPress, variant = 'primary', size = 'lg', icon, loading, disabled, haptic = 'light', style, accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  /** primary: the one main action on a screen. secondary: everything else. */
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  size?: 'lg' | 'md';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  /** Pass null when the action it triggers already gives its own haptic. */
  haptic?: Haptic | null;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const bg =
    variant === 'primary' ? c.accent
    : variant === 'secondary' ? c.panelHi
    : 'transparent';
  const fg = variant === 'primary' ? c.onAccent : variant === 'danger' ? c.danger : c.text;
  const borderColor =
    variant === 'primary' ? c.accentBorder
    : variant === 'outline' ? c.border
    : variant === 'danger' ? c.danger
    : 'transparent';
  return (
    <PressableScale
      onPress={onPress}
      haptic={haptic ?? undefined}
      disabled={disabled || loading}
      accessibilityLabel={accessibilityLabel ?? label}
      style={[{
        minHeight: size === 'lg' ? layout.buttonLg : layout.buttonMd,
        borderRadius: radius.md,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.sm,
        paddingHorizontal: space.lg,
        paddingVertical: space.xs,
        opacity: disabled ? 0.45 : 1,
      }, style]}
    >
      {loading
        ? <ActivityIndicator size="small" color={fg} />
        : <>
            {icon && <Ionicons name={icon} size={18} color={fg} />}
            <Text maxFontSizeMultiplier={1.6} numberOfLines={2} style={[type.bodyStrong, { color: fg, textAlign: 'center', flexShrink: 1 }]}>{label}</Text>
          </>}
    </PressableScale>
  );
}

/** A round icon-only button with a full-size touch target. */
export function IconButton({
  icon, onPress, label, tone = 'text', filled = true, size = 22, haptic, style,
}: {
  icon: IconName;
  onPress: () => void;
  /** Read by screen readers: say what the button does. */
  label: string;
  tone?: Tone;
  filled?: boolean;
  size?: number;
  haptic?: Haptic;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      haptic={haptic}
      accessibilityLabel={label}
      style={[{
        width: minHit, height: minHit, borderRadius: minHit / 2,
        alignItems: 'center', justifyContent: 'center',
        backgroundColor: filled ? c.panelHi : 'transparent',
      }, style]}
    >
      <Ionicons name={icon} size={size} color={toneColor(c, tone)} />
    </PressableScale>
  );
}

// ─── Panel ─────────────────────────────────────────────────────────────────────

/** The one grouping surface, in frosted glass. Never put a Panel inside a Panel. */
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ borderRadius: radius.lg, padding: space.lg }, style]}>
      <GlassFill radius={radius.lg} />
      {children}
    </View>
  );
}

// ─── Segmented meter ───────────────────────────────────────────────────────────

function MeterSegment({ index, count, progress, on }: {
  index: number; count: number; progress: SharedValue<number>; on: string;
}) {
  const fill = useAnimatedStyle(() => {
    const part = Math.min(Math.max(progress.get() * count - index, 0), 1);
    return { width: `${part * 100}%` };
  });
  return <Animated.View style={[{ height: '100%', backgroundColor: on, borderRadius: 2 }, fill]} />;
}

/** Progress from 0 to 1 as a row of segments. The fill animates when the value changes. */
export function Meter({
  value, segments = 12, height = 6, label,
}: { value: number; segments?: number; height?: number; label?: string }) {
  const { c } = useTheme();
  const clamped = Math.min(Math.max(value || 0, 0), 1);
  const progress = useSharedValue(0);
  useEffect(() => { progress.set(withSpring(clamped, spring.smooth)); }, [clamped, progress]);
  return (
    <View
      style={{ flexDirection: 'row', gap: 3, height }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
    >
      {Array.from({ length: segments }, (_, i) => (
        <View key={i} style={{ flex: 1, height, backgroundColor: c.meterOff, borderRadius: 2, overflow: 'hidden' }}>
          <MeterSegment index={i} count={segments} progress={progress} on={c.meterOn} />
        </View>
      ))}
    </View>
  );
}

// ─── List row ──────────────────────────────────────────────────────────────────

/**
 * A full-width row: icon, title, optional second line, optional value and a
 * chevron when it leads somewhere. Rows are divided by hairlines, not boxed.
 */
export function ListRow({
  icon, title, sub, value, onPress, trailing, tone = 'text', iconTone = 'accent', divider = true, haptic = 'select', accessibilityLabel,
}: {
  icon?: IconName;
  title: string;
  sub?: string;
  value?: string;
  onPress?: () => void;
  /** Replaces the chevron (for example a play icon). */
  trailing?: IconName;
  tone?: Tone;
  iconTone?: Tone;
  divider?: boolean;
  haptic?: Haptic;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const body = (
    <>
      {icon && <Ionicons name={icon} size={22} color={toneColor(c, tone === 'danger' ? 'danger' : iconTone)} style={{ width: 24 }} />}
      <View style={{ flex: 1 }}>
        <Txt variant="bodyStrong" tone={tone} numberOfLines={1}>{title}</Txt>
        {!!sub && <Txt variant="sub" tone="muted" numberOfLines={2}>{sub}</Txt>}
      </View>
      {!!value && <Txt variant="numSm" tone="muted">{value}</Txt>}
      {onPress && <Ionicons name={trailing ?? 'chevron-forward'} size={trailing ? 24 : 18} color={trailing ? c.accentFg : c.textMuted} />}
    </>
  );
  const rowStyle: ViewStyle = {
    minHeight: layout.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: divider ? 1 : 0,
    borderBottomColor: c.line,
  };
  if (!onPress) return <View style={rowStyle}>{body}</View>;
  return (
    <PressableScale onPress={onPress} haptic={haptic} style={rowStyle} accessibilityLabel={accessibilityLabel ?? title}>
      {body}
    </PressableScale>
  );
}
