/**
 * Walkout's numbers and rows: big figures with a quiet unit, section titles,
 * bars, and the hairline rows every list is made of.
 */

import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { widestWordFits } from '@/lib/bigNumber';
import { bigType, font, layout, minHit, space, spring, useTheme, type Haptic, type Palette } from '@/theme';
import { Icon, PressableScale, Txt, type IconName } from './index';

/** Big figures stop growing here, so a large system text size never pushes them off the screen. */
const MAX_SCALE = 1.3;
/** The arrow at the end of a row is the quietest thing on it. */
const CHEVRON = '#6A6A73';

/** How close to a target, from 0 to 1: far off, low, getting there, almost, hit. */
export function statusColor(c: Palette, share: number): string {
  if (share >= 0.95) return c.accent;
  if (share >= 0.8) return c.good;
  if (share >= 0.6) return c.warn;
  if (share >= 0.4) return c.orange;
  return c.danger;
}

// ─── Text ──────────────────────────────────────────────────────────────────────

/** A name or number in Big Shoulders at any size. */
export function Big({ size, black, line, color, style, ...rest }: TextProps & {
  size: number; black?: boolean; line?: number; color?: string; style?: StyleProp<TextStyle>;
}) {
  const { c } = useTheme();
  const { marginVertical, ...text } = bigType(size, { black, line });
  // A top margin of the caller's is added to the one that trims the line. A browser and a phone disagree on which of two wins.
  const trim = Number(marginVertical);
  const own = StyleSheet.flatten(style)?.marginTop;
  return (
    <Text
      maxFontSizeMultiplier={MAX_SCALE}
      {...rest}
      style={[text, { color: color ?? c.text }, style, { marginTop: trim + (typeof own === 'number' ? own : 0), marginBottom: trim }]}
    />
  );
}

/** The gap a space leaves in Big Shoulders, as a share of the size. */
const WORD_GAP = 0.22;

/**
 * A screen's big name, over as many lines as it needs. Every word is a text of its
 * own, because one text with lines this close together loses the tops of its letters on iPhone.
 */
export function BigName({ children, end, size, endSize, line, color, endColor, center, maxFontSizeMultiplier }: {
  children: string;
  /** Words for a line of their own under the name: "Push Day" "done". */
  end?: string;
  size: number;
  /** For an `end` that needs a size of its own to fit. */
  endSize?: number;
  line?: number;
  color?: string;
  endColor?: string;
  center?: boolean;
  maxFontSizeMultiplier?: number;
}) {
  const word = { size, black: true, line, maxFontSizeMultiplier };
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={end ? `${children} ${end}` : children}
      style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: size * WORD_GAP, ...(center ? { justifyContent: 'center' } : { marginLeft: size * -0.04 }) }}
    >
      {children.trim().split(/\s+/).map((w, i) => <Big key={i} {...word} color={color} style={{ maxWidth: '100%' }}>{w}</Big>)}
      {!!end && <Big {...word} size={endSize ?? size} color={endColor ?? color} style={[{ width: '100%' }, center && { textAlign: 'center' }]}>{end}</Big>}
    </View>
  );
}

/** A page's title in our own words, over as many lines as it needs. A narrow phone or large text never breaks a word in two. */
export function PageName({ children, size, line, center }: { children: string; size: number; line?: number; center?: boolean }) {
  const most = widestWordFits(children, useWindowDimensions().width - layout.screenPad * 2);
  return (
    <BigName size={Math.min(size, most)} line={line} center={center} maxFontSizeMultiplier={Math.max(1, Math.min(MAX_SCALE, most / size))}>
      {children}
    </BigName>
  );
}

/** A browser makes the line taller for the unit's own font. A phone keeps the line height it was given. */
const SAME_LINE = Platform.OS === 'web' ? { lineHeight: 0 } : null;

/** The unit after a big number, inside the same line of text. */
export function Unit({ children, size = 15, color, bold }: { children: ReactNode; size?: number; color?: string; bold?: boolean }) {
  const { c } = useTheme();
  return (
    <Text style={[{ fontFamily: bold ? font.bold : font.semibold, fontSize: size, letterSpacing: 0, textTransform: 'none', color: color ?? c.textMuted }, SAME_LINE]}>
      {' '}{children}
    </Text>
  );
}

/** A number and its unit, for the right side of a row: "185 lb". */
export function Num({ value, unit, size = 26, color, unitColor }: {
  value: string | number; unit?: string; size?: number; color?: string; unitColor?: string;
}) {
  const { c } = useTheme();
  return <Big size={size} color={color} numberOfLines={1}>{value}{!!unit && <Unit color={unitColor ?? c.textSoft}>{unit}</Unit>}</Big>;
}

/** "185 lb × 7 reps" on one line. */
export function SetFigure({ weight, reps, size = 26, color }: { weight: string | number; reps: string | number; size?: number; color?: string }) {
  const { c } = useTheme();
  return (
    <Big size={size} color={color} numberOfLines={1}>
      {weight}<Unit color={c.textSoft}>lb</Unit><Unit size={16}>× </Unit>{reps}<Unit color={c.textSoft}>{String(reps) === '1' ? 'rep' : 'reps'}</Unit>
    </Big>
  );
}

/** A section's name, with one quiet fact on the right. */
export function SectionTitle({ children, note, noteColor, first, style }: {
  children: ReactNode; note?: ReactNode; noteColor?: string; first?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginTop: first ? 0 : 22, marginBottom: 6 }, style]}>
      <Txt variant="title" accessibilityRole="header" style={{ flexShrink: 1 }}>{children}</Txt>
      {typeof note === 'string' ? <Txt variant="numSm" style={{ color: noteColor ?? c.textMuted }}>{note}</Txt> : note}
    </View>
  );
}

// ─── Bar ───────────────────────────────────────────────────────────────────────

/** The gap between the part inside the target and the part over it. */
const OVER_GAP = 3;

/**
 * How far along, from 0 to 1. Past 1 the bar shows the whole amount: the target
 * in its own colour, and what went over it in coral.
 */
export function Bar({ value, color, track, height = 12, label }: {
  value: number;
  /** Follows how close the value is to the target when left out. */
  color?: string;
  /** The part that is not there yet, on a card of its own colour. */
  track?: string;
  height?: number;
  label?: string;
}) {
  const { c } = useTheme();
  const share = Math.max(value || 0, 0);
  const inside = share > 1 ? 1 / share : share;
  const over = share > 1;
  const grow = useSharedValue(0);
  useEffect(() => { grow.set(withSpring(inside, spring.smooth)); }, [inside, grow]);
  const fill = useAnimatedStyle(() => ({ width: `${grow.get() * 100}%` }));
  const r = height > 8 ? 4 : 3;
  return (
    <View
      accessible={!!label}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(share * 100) }}
      style={{ height, borderRadius: r, backgroundColor: over ? c.danger : track ?? c.meterOff, overflow: 'hidden' }}
    >
      <Animated.View
        style={[{
          height, backgroundColor: color ?? statusColor(c, over ? 1 : share),
          borderTopRightRadius: over ? 0 : r, borderBottomRightRadius: over ? 0 : r,
        }, fill]}
      >
        {over && <View style={{ position: 'absolute', right: -OVER_GAP, top: 0, bottom: 0, width: OVER_GAP, backgroundColor: c.bg }} />}
      </Animated.View>
    </View>
  );
}

// ─── Three numbers, and what the colours mean ─────────────────────────────────

/** The colours for words on a page filled with one colour. */
export interface Ink { text: string; muted: string; line: string }

/** Two or three numbers side by side with hairlines between them. */
export function Three({ items, ink }: { items: readonly { value: string | number; unit?: string; label: string; color?: string }[]; ink?: Ink }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row' }}>
      {items.map((x, i) => (
        <View
          key={x.label}
          accessible
          accessibilityLabel={`${x.label}: ${x.value}${x.unit ? ` ${x.unit}` : ''}`}
          style={[{ flexGrow: 1, paddingRight: 10 }, i > 0 && { borderLeftWidth: 1, borderLeftColor: ink?.line ?? c.meterOff, paddingLeft: 14 }]}
        >
          <Big size={34} color={x.color ?? ink?.text} numberOfLines={1}>{x.value}{!!x.unit && <Unit color={ink?.muted}>{x.unit}</Unit>}</Big>
          <Txt variant="numSm" tone="muted" style={[{ marginTop: 5 }, ink && { color: ink.muted }]}>{x.label}</Txt>
        </View>
      ))}
    </View>
  );
}

/** The key to the colours on a body: a small square and a word for each. */
export function ColourKey({ items, label, small, gap = small ? 12 : 14 }: {
  items: readonly { color: string; label: string }[]; label?: string; small?: boolean; gap?: number;
}) {
  const variant = small ? 'caption' : 'numSm';
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: gap, rowGap: 6 }}>
      {!!label && <Txt variant={variant} tone="soft">{label}</Txt>}
      {items.map(x => (
        <View key={x.label} style={{ flexDirection: 'row', alignItems: 'center', gap: small ? 5 : 6 }}>
          <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: x.color }} />
          <Txt variant={variant} tone="soft">{x.label}</Txt>
        </View>
      ))}
    </View>
  );
}

// ─── Row ───────────────────────────────────────────────────────────────────────

/** An icon at the start of a row, in the row's 28-point lead. */
export function RowIcon({ name, color }: { name: IconName; color?: string }) {
  const { c } = useTheme();
  return <Icon name={name} size={22} color={color ?? c.text} style={{ width: 28, alignItems: 'center' }} />;
}

/** The play button at the end of a row. Without `onPress` it is only drawn, for a row that is itself the button. */
export function RoundPlay({ onPress, label }: { onPress?: () => void; label?: string }) {
  const { c } = useTheme();
  const round: ViewStyle = {
    width: minHit, height: minHit, borderRadius: minHit / 2, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.panelHiBorder,
  };
  const icon = <Icon name="play" size={24} color={c.text} />;
  if (!onPress) return <View style={round}>{icon}</View>;
  return <PressableScale onPress={onPress} accessibilityLabel={label} style={round}>{icon}</PressableScale>;
}

/** A small lime tag: "Up next", "Record". */
export function Tag({ children, size = 'md' }: { children: string; size?: 'sm' | 'md' | 'lg' }) {
  const { c } = useTheme();
  const [text, tall, wide] = { sm: [13, 3, 8], md: [15, 4, 10], lg: [16, 6, 12] }[size];
  return (
    <View style={{ backgroundColor: c.accent, borderRadius: 8, paddingVertical: tall, paddingHorizontal: wide }}>
      <Text maxFontSizeMultiplier={MAX_SCALE} style={{ fontFamily: font.bold, fontSize: text, lineHeight: text + 3, color: '#000000' }}>{children}</Text>
    </View>
  );
}

/**
 * A row between hairlines. `big` sets the title in Big Shoulders, for a workout or a lift.
 * With `onPress` the text is the button; whatever is in `right` stays a button of its own.
 */
export function Row({
  lead, title, titleColor, big, sub, right, whole, chevron, first, minHeight = layout.row, pad = 7, onPress, haptic = 'select',
  accessibilityLabel, accessibilityHint, disabled,
}: {
  lead?: ReactNode;
  title: string;
  titleColor?: string;
  big?: boolean;
  sub?: ReactNode;
  right?: ReactNode;
  /** What is on the right is part of the row's own button. Always so with a chevron. */
  whole?: boolean;
  chevron?: boolean;
  first?: boolean;
  minHeight?: number;
  /** Space above and below what is in the row. */
  pad?: number;
  onPress?: () => void;
  haptic?: Haptic;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  disabled?: boolean;
}) {
  const { c } = useTheme();
  const line: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: space.md, borderTopWidth: first ? 0 : 1, borderTopColor: c.line };
  const inner: ViewStyle = { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: first ? minHeight : minHeight - 1, paddingVertical: pad };
  const text = (
    <>
      {lead}
      <View style={{ flex: 1 }}>
        <Txt variant={big ? 'heading' : 'bodyStrong'} numberOfLines={2} style={titleColor ? { color: titleColor } : undefined}>{title}</Txt>
        {!!sub && (typeof sub === 'string'
          ? <Txt variant="sub" tone="muted" numberOfLines={2} style={{ marginTop: big ? 4 : 1 }}>{sub}</Txt>
          : sub)}
      </View>
    </>
  );
  const end = chevron ? <Icon name="chevron-forward" size={20} color={CHEVRON} /> : null;
  if (!onPress) return <View style={line}><View style={inner}>{text}{right}{end}</View></View>;
  // A row whose right side is a button keeps the two apart; otherwise the whole row is one button
  return (
    <View style={line}>
      <PressableScale
        onPress={onPress}
        haptic={haptic}
        disabled={disabled}
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityHint={accessibilityHint}
        style={inner}
      >
        {text}
        {(chevron || whole) && right}
        {end}
      </PressableScale>
      {!chevron && !whole && right}
    </View>
  );
}
