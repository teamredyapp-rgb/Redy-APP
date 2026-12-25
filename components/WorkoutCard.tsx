/**
 * The full-height workout card: the body with its trained muscles lit, the
 * workout's name over it, the numbers to beat and the three actions under the
 * thumb. Today shows one; the Train tab's deck is made of them.
 */

import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { BodyArt } from '@/components/BodyArt';
import { relativeDate } from '@/components/train/format';
import { Icon, PressableScale, Txt, type IconName } from '@/components/ui';
import { Big, BigName } from '@/components/ui/figures';
import type { BodyView } from '@/constants/bodyPictures';
import type { BodyLook } from '@/lib/muscles';
import { toBeat, type Plan } from '@/lib/plans';
import { bigType, font, makeStyles, useTheme } from '@/theme';

/** The card's own black. The picture fades into it, so the two must match. */
export const CARD_FILL = '#0B0B0D';
export const CARD_PAD = 18;

export const CARD_FADE = `linear-gradient(180deg, rgba(11,11,13,0) 34%, rgba(11,11,13,0.72) 56%, ${CARD_FILL} 72%)`;
export const CARD_GLOSS = 'linear-gradient(158deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.06) 16%, rgba(255,255,255,0) 34%), '
  + 'linear-gradient(0deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0) 18%)';

export const CARD_EDGE = 'inset 0px 1.5px 0px rgba(255,255,255,0.30), inset 0px 0px 0px 1px rgba(255,255,255,0.07)';

/** The picture side of a card: black, the art, the fade it sinks into, and the light on the glass. */
export function CardArt({ children, radius }: { children?: ReactNode; radius: number }) {
  const round = { borderRadius: radius };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, round, { overflow: 'hidden', backgroundColor: '#000000' }]}>
      {children}
      <View style={[StyleSheet.absoluteFill, { backgroundImage: CARD_FADE }]} />
      <View
        style={[StyleSheet.absoluteFill, round, {
          backgroundImage: CARD_GLOSS,
          boxShadow: CARD_EDGE,
        }]}
      />
    </View>
  );
}

/** These pictures start mid-body, so their top edge has to stay outside the card. */
export const CUT_AT_TOP: readonly BodyView[] = ['legs', 'legsBack', 'squat', 'calves', 'biceps', 'core'];
/** How far down the card the picture ends, where the fade has all but covered it. */
const ART_END = 0.73;
const ART_RISE = 34;
/** The picture's own soft end, for a card that is not in front and has no fade yet. */
const ART_FOOT = 'linear-gradient(180deg, rgba(0,0,0,0) 84%, #000000 99%)';
/** How far the picture moves up for every extra line of the name under it. */
const LINE_RISE = 30;

/** The body on a card of any height: it always ends inside the fade, by moving down or, when it is cut at the top, by growing. */
export function CardBody({ look, title, width, height, end = ART_END }: { look: BodyLook; title: string; width: number; height: number; end?: number }) {
  const cut = CUT_AT_TOP.includes(look.view);
  const size = cut ? Math.max(width, height * end + ART_RISE) : width;
  const top = cut ? -ART_RISE : height * end - size - (nameLines(title, width - CARD_PAD * 2) - 1) * LINE_RISE;
  return (
    <View style={{ position: 'absolute', left: (width - size) / 2, top, width: size, height: size }}>
      <BodyArt look={look} />
      <View style={[StyleSheet.absoluteFill, { backgroundImage: ART_FOOT }]} />
    </View>
  );
}

/** A small black tag on the picture. `quiet` is the one on the right. */
export function CardChip({ children, quiet }: { children: string; quiet?: boolean }) {
  const s = useStyles();
  return (
    <View style={s.chip}>
      <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[s.chipText, quiet && s.chipQuiet]}>{children}</Text>
    </View>
  );
}

/** The size of a workout's name on its card. */
const NAME = 62;
/** A letter and a space in Big Shoulders Black, as a share of the size. */
const LETTER = 0.47;
const SPACE = 0.22;

/** About how many lines a name takes on its card. */
function nameLines(name: string, width: number): number {
  const size = nameSize(name, NAME, width);
  let lines = 1;
  let used = 0;
  for (const word of name.trim().split(/\s+/)) {
    const need = word.length * LETTER * size;
    const gap = used > 0 ? SPACE * size : 0;
    if (used > 0 && used + gap + need > width) { lines += 1; used = need; } else used += gap + need;
  }
  return lines;
}

/** A name that always fits: long words and long names step down in size. */
export function nameSize(name: string, base: number, width: number): number {
  const longest = Math.max(...name.split(/\s+/).map(w => w.length), 1);
  const fits = width / (LETTER * longest);
  return Math.round(Math.min(base, fits, name.length > 26 ? base * 0.72 : base));
}

export function lastDoneText(plan: Plan): string {
  if (!plan.lastDone) return 'New for you.';
  const when = relativeDate(plan.lastDone);
  return when === 'Today' ? 'Done today.' : `Last done ${/^[A-Z][a-z]+ \d/.test(when) ? when : when.toLowerCase()}.`;
}

export const liftCount = (n: number) => `${n} ${n === 1 ? 'lift' : 'lifts'}`;

/** "6 lifts, about 48 min. Last done Dec 7." */
export function planLine(plan: Plan): string {
  const size = `${liftCount(plan.lifts.length)}, about ${plan.minutes} min.`;
  return plan.source.kind === 'kit' && !plan.lastDone
    ? `A starter workout: ${size} We fill in the weights as you go.`
    : `${size} ${lastDoneText(plan)}`;
}

/** "Bench to beat 185 lb × 7 reps", in one line of text so it wraps like one. */
function ToBeat({ plan }: { plan: Plan }) {
  const s = useStyles();
  const beat = toBeat(plan);
  if (!beat) return null;
  return (
    <Text maxFontSizeMultiplier={1.3} style={s.beat}>
      {beat.name} to beat{'  '}
      <Text style={s.beatNum}>{beat.last.weight}</Text> lb <Text style={s.beatX}> × </Text>
      <Text style={s.beatNum}> {beat.last.reps}</Text> {beat.last.reps === '1' ? 'rep' : 'reps'}
    </Text>
  );
}

/** Name, size and numbers of a workout, at the foot of its card. */
export function CardWords({ title, line, plan, width }: { title: string; line: string; plan?: Plan; width: number }) {
  return (
    <>
      <BigName size={nameSize(title, NAME, width)}>{title}</BigName>
      <Txt variant="sub" tone="soft" style={{ fontSize: 16, lineHeight: 22, marginTop: 8 }}>{line}</Txt>
      {plan && <ToBeat plan={plan} />}
    </>
  );
}

function RoundAction({ icon, label, onPress, people, accessibilityLabel, accessibilityHint }: {
  icon: IconName; label: string; onPress: () => void; people?: boolean; accessibilityLabel?: string; accessibilityHint?: string;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <PressableScale onPress={onPress} accessibilityLabel={accessibilityLabel ?? label} accessibilityHint={accessibilityHint} style={s.act}>
      <View style={[s.round, people && { backgroundColor: c.violetDeep, borderColor: c.violet }]}>
        <Icon name={icon} size={24} color={people ? c.violet : c.text} />
      </View>
      <Txt variant="caption" tone={people ? 'violet' : 'soft'} maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ lineHeight: 15 }}>{label}</Txt>
    </PressableScale>
  );
}

export interface CardAction { icon: IconName; label: string; onPress: () => void; accessibilityLabel?: string; accessibilityHint?: string }

/** One small action, the big lime one, and training with somebody. */
export function CardActions({ left, main, onInvite, style }: {
  left: CardAction;
  main: { label: string; onPress: () => void; accessibilityLabel: string };
  onInvite: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={[s.actions, style]}>
      <RoundAction {...left} />
      <PressableScale onPress={main.onPress} accessibilityLabel={main.accessibilityLabel} style={s.go}>
        <Icon name="play" size={24} color={c.onAccent} />
        <Big size={28} black color={c.onAccent} numberOfLines={1}>{main.label}</Big>
      </PressableScale>
      <RoundAction icon="person-add-outline" label="Invite" people onPress={onInvite} accessibilityLabel="Invite a partner" accessibilityHint="Opens Link Up" />
    </View>
  );
}

const useStyles = makeStyles(c => ({
  chip: {
    borderRadius: 99, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: '#000000',
    paddingVertical: 7, paddingHorizontal: 12, flexShrink: 1,
  },
  chipText: { fontFamily: font.bold, fontSize: 15, lineHeight: 18, color: c.text },
  chipQuiet: { fontFamily: font.semibold, color: c.textSoft },

  beat: { fontFamily: font.semibold, fontSize: 15, lineHeight: 36, color: c.textSoft, marginTop: 3, marginBottom: -7 },
  beatNum: { ...bigType(30), marginVertical: 0, color: c.text },
  beatX: { fontSize: 18, color: c.textMuted },

  actions: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 16 },
  act: { width: 60, alignItems: 'center', gap: 5 },
  round: {
    width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.border, boxShadow: 'inset 0px 1.5px 0px rgba(255,255,255,0.14)',
  },
  go: {
    flex: 1, minHeight: 62, borderRadius: 31, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: 12, paddingVertical: 8, backgroundColor: c.accent, boxShadow: c.accentGloss,
  },
}));
