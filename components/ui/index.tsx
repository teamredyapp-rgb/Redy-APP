/**
 * Walkout building blocks shared by every screen: text, pressables, buttons,
 * panels, the segmented meter and list rows.
 */

import { useEffect, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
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
  tight,
  type,
  useTheme,
  type Haptic,
  type Palette,
  type TypeVariant,
} from '@/theme';
import { Icon, type IconName } from './Icon';

export { Icon, type IconName };
export type Tone = 'text' | 'soft' | 'muted' | 'accent' | 'onAccent' | 'violet' | 'danger' | 'warn';

export function toneColor(c: Palette, tone: Tone): string {
  switch (tone) {
    case 'soft': return c.textSoft;
    case 'muted': return c.textMuted;
    case 'accent': return c.accentFg;
    case 'onAccent': return c.onAccent;
    case 'violet': return c.violet;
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
  return <Text maxFontSizeMultiplier={2} {...rest} style={[type[variant], tight(variant), { color: toneColor(c, tone) }, style]} />;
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
  // The animated opacity replaces the one in `style`, which is how a disabled button is dimmed
  const { opacity } = StyleSheet.flatten(style) ?? {};
  const rested = typeof opacity === 'number' ? opacity : 1;
  const anim = useAnimatedStyle(() => ({
    opacity: rested * (1 - 0.18 * pressed.get()),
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

/**
 * primary: the one next thing to do on a screen. secondary: everything else.
 * violet: anything done with other people; people: the same, where it is the answer to them. danger: the way out that cannot be undone.
 * remove: the same, where it can be undone.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'violet' | 'people' | 'danger' | 'remove';
export type ButtonSize = 'lg' | 'md';

/** How a button looks: its box, its label and the colour of its icon. */
export function buttonLook(c: Palette, variant: ButtonVariant, size: ButtonSize) {
  const [fill, edge, fg] = {
    primary: [c.accent, c.accentBorder, c.onAccent],
    secondary: [c.panelHi, c.panelHiBorder, c.text],
    outline: ['transparent', c.border, c.text],
    violet: [c.violetFill, c.violet, c.violetText],
    people: [c.violet, c.violet, c.onAccent],
    danger: ['transparent', c.danger, c.danger],
    remove: [c.panelHi, c.panelHiBorder, c.danger],
  }[variant];
  const lime = variant === 'primary' && size === 'lg';
  const box: ViewStyle = {
    minHeight: lime ? layout.buttonLg : size === 'lg' ? layout.button : layout.buttonMd,
    borderRadius: lime ? radius.buttonLg : size === 'lg' ? radius.button : layout.buttonMd / 2,
    backgroundColor: fill,
    // The shine on the lime button has to reach its edge, so it has no outline of its own
    ...(lime ? { boxShadow: c.accentGloss } : { borderWidth: 1.5, borderColor: edge }),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: lime ? 10 : space.sm,
    paddingHorizontal: size === 'lg' ? space.lg : 18,
    paddingVertical: space.sm,
  };
  const variantOfText: TypeVariant = lime ? 'buttonLg' : 'button';
  const label: TextStyle = { ...type[variantOfText], ...tight(variantOfText), color: fg, textAlign: 'center', flexShrink: 1 };
  return { box, label, fg, iconSize: lime ? 22 : 20 };
}

export function Button({
  label, onPress, variant = 'primary', size = 'lg', icon, loading, disabled, haptic = 'light', style, accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  /** Pass null when the action it triggers already gives its own haptic. */
  haptic?: Haptic | null;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const look = buttonLook(c, variant, size);
  return (
    <PressableScale
      onPress={onPress}
      haptic={haptic ?? undefined}
      disabled={disabled || loading}
      accessibilityLabel={accessibilityLabel ?? label}
      style={[look.box, disabled && { opacity: 0.45 }, style]}
    >
      {loading
        ? <ActivityIndicator size="small" color={look.fg} />
        : <>
            {icon && <Icon name={icon} size={look.iconSize} color={look.fg} />}
            <Text maxFontSizeMultiplier={1.6} numberOfLines={2} style={look.label}>{label}</Text>
          </>}
    </PressableScale>
  );
}

/** A round icon-only button with a full-size touch target. */
export function IconButton({
  icon, onPress, label, tone = 'text', filled = true, people, size = 22, haptic, style,
}: {
  icon: IconName;
  onPress: () => void;
  /** Read by screen readers: say what the button does. */
  label: string;
  tone?: Tone;
  filled?: boolean;
  /** Violet, for anything done with other people. */
  people?: boolean;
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
        ...(filled && { backgroundColor: people ? c.violetDeep : c.panelHi, borderWidth: 1.5, borderColor: people ? c.violet : c.panelHiBorder }),
      }, style]}
    >
      <Icon name={icon} size={size} color={toneColor(c, people ? 'violet' : tone)} />
    </PressableScale>
  );
}

// ─── Panel ─────────────────────────────────────────────────────────────────────

/** The one grouping surface: near black, lit along its top edge. Never put a Panel inside a Panel. */
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View
      style={[{
        borderRadius: radius.lg, paddingVertical: 14, paddingHorizontal: space.lg,
        backgroundColor: c.panel, boxShadow: c.panelEdge,
      }, style]}
    >
      {children}
    </View>
  );
}

// ─── Segmented meter ───────────────────────────────────────────────────────────

function MeterSegment({ index, count, progress, on, corner }: {
  index: number; count: number; progress: SharedValue<number>; on: string; corner: number;
}) {
  const fill = useAnimatedStyle(() => {
    const part = Math.min(Math.max(progress.get() * count - index, 0), 1);
    return { width: `${part * 100}%` };
  });
  return <Animated.View style={[{ height: '100%', backgroundColor: on, borderRadius: corner }, fill]} />;
}

/** Progress from 0 to 1 as a row of segments. The fill animates when the value changes. */
export function Meter({
  value, segments = 12, height = 6, gap = 3, label,
}: { value: number; segments?: number; height?: number; gap?: number; label?: string }) {
  const { c } = useTheme();
  const corner = height > 6 ? 3 : 2;
  const clamped = Math.min(Math.max(value || 0, 0), 1);
  const progress = useSharedValue(0);
  useEffect(() => { progress.set(withSpring(clamped, spring.smooth)); }, [clamped, progress]);
  return (
    <View
      style={{ flexDirection: 'row', gap, height }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
    >
      {Array.from({ length: segments }, (_, i) => (
        <View key={i} style={{ flex: 1, height, backgroundColor: c.meterOff, borderRadius: corner, overflow: 'hidden' }}>
          <MeterSegment index={i} count={segments} progress={progress} on={c.meterOn} corner={corner} />
        </View>
      ))}
    </View>
  );
}

// ─── List row ──────────────────────────────────────────────────────────────────

/** The arrow at the end of a row is the quietest thing on it. */
const CHEVRON = '#6A6A73';

/**
 * A full-width row: icon, title, optional second line, optional value and a
 * chevron when it leads somewhere. Rows are divided by hairlines, not boxed.
 */
export function ListRow({
  icon, title, sub, value, onPress, trailing, tone = 'text', iconTone = 'text', divider = true, haptic = 'select', accessibilityLabel,
}: {
  icon?: IconName;
  title: string;
  sub?: string;
  value?: string;
  onPress?: () => void;
  /** Replaces the chevron with this icon in a round button (for example play). */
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
      {icon && <Icon name={icon} size={22} color={toneColor(c, tone === 'danger' ? 'danger' : iconTone)} style={{ width: 28, alignItems: 'center' }} />}
      <View style={{ flex: 1 }}>
        <Txt variant="bodyStrong" tone={tone} numberOfLines={1}>{title}</Txt>
        {!!sub && <Txt variant="sub" tone="muted" numberOfLines={2}>{sub}</Txt>}
      </View>
      {!!value && <Txt variant="numSm" tone="muted">{value}</Txt>}
      {onPress && (trailing
        ? (
          <View
            style={{
              width: minHit, height: minHit, borderRadius: minHit / 2, alignItems: 'center', justifyContent: 'center',
              backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.panelHiBorder,
            }}
          >
            <Icon name={trailing} size={22} color={c.text} />
          </View>
        )
        : <Icon name="chevron-forward" size={20} color={CHEVRON} />)}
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
