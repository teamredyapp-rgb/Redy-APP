/**
 * Link Up in the live workout: the violet card with your partner's latest set, record
 * or finish and how far along everybody is, and the notice for the moments that
 * happen while that card is not on the screen.
 */

import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, FadeOut } from 'react-native-reanimated';

import { PlayerAvatar } from '@/components/PlayerAvatar';
import { firstName } from '@/components/social/shared';
import { plural } from '@/components/train/format';
import { Button, Txt } from '@/components/ui';
import { Bar, Big, Unit } from '@/components/ui/figures';
import { LINKUP_NAME } from '@/constants/social';
import { fitLine } from '@/lib/bigNumber';
import type { LinkUpEvent, LinkUpLive, LinkUpMember } from '@/lib/linkUp';
import type { PlayerCard } from '@/lib/social';
import { layout, makeStyles, spring, useTheme } from '@/theme';

const HYPE_COOLDOWN_MS = 3000;
const TOAST_MS = 3200;
/** A record is sent right after its set, and either can arrive first. */
const SAME_SET_MS = 10_000;

const PAD = 16;
const NUMBER = 84;
/** On a short phone the set in front of you needs the room. */
const NUMBER_SHORT = 56;
const SHORT_SCREEN = 760;
/** "lb", "×" and "reps" next to the two numbers. */
const UNITS_W = 124;
const SOFT = '#D3CCEE';
const TRACK = '#2E2752';
/** The lift under the card is laid this far over it. */
export const CARD_OVERLAP = 24;

interface SetPayload { exercise?: string; weight?: number; reps?: string; sets?: number }
const payloadOf = (e: LinkUpEvent) => e.payload as SetPayload;

const nameOf = (card?: PlayerCard) => firstName(card?.display_name) ?? 'Your partner';

function headline(e: LinkUpEvent, who: string): string {
  switch (e.kind) {
    case 'set': return `${who} logged a set`;
    case 'pr': return `${who} hit a record`;
    case 'hype': return `${who} sent hype`;
    case 'finish': return `${who} is done`;
  }
}

/** "95 lb × 8 reps", or only the reps without a weight. */
function setWords({ weight, reps }: SetPayload): string {
  const r = reps ?? '0';
  return `${weight ? `${weight} lb × ` : ''}${r} ${r === '1' ? 'rep' : 'reps'}`;
}

/** The last thing somebody else did. A set that was a record counts as the record. */
function lastMoment(events: LinkUpEvent[], myId: string): LinkUpEvent | undefined {
  const theirs = events.filter(e => e.user_id !== myId && e.kind !== 'hype');
  const last = theirs.at(-1);
  if (last?.kind !== 'set') return last;
  const set = payloadOf(last);
  return theirs.find(e => {
    const p = payloadOf(e);
    return e.kind === 'pr' && e.user_id === last.user_id && p.exercise === set.exercise && p.weight === set.weight
      && Math.abs(Date.parse(e.created_at) - Date.parse(last.created_at)) < SAME_SET_MS;
  }) ?? last;
}

/** Hype rests for a moment after each one, so it can't be spammed. */
function HypeButton({ onHype }: { onHype: () => void }) {
  const [cooling, setCooling] = useState(false);
  useEffect(() => {
    if (!cooling) return;
    const t = setTimeout(() => setCooling(false), HYPE_COOLDOWN_MS);
    return () => clearTimeout(t);
  }, [cooling]);
  return (
    <Button
      label={cooling ? 'Sent' : 'Hype'}
      variant="violet"
      size="md"
      disabled={cooling}
      onPress={() => { setCooling(true); onHype(); }}
      accessibilityLabel={cooling ? 'Hype sent' : 'Send hype to your group'}
    />
  );
}

export function LinkUpBar({ live, myId, setsDone, lift, attached, onHype }: {
  live: LinkUpLive;
  myId: string;
  /** Sets you have logged, which the server hears about a moment later. */
  setsDone: number;
  /** The lift you are on. */
  lift?: string;
  /** The lift's card lies over the bottom of this one. */
  attached?: boolean;
  onHype: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const { width, height } = useWindowDimensions();
  const { members, events, cards } = live;

  const others = members.filter(m => m.user_id !== myId);
  const moment = lastMoment(events, myId);
  const shown = others.find(m => m.user_id === moment?.user_id) ?? others[0];
  const who = shown ? nameOf(cards.get(shown.user_id)) : '';
  const event = shown && moment?.user_id === shown.user_id ? moment : undefined;
  const p = event ? payloadOf(event) : {};

  const title = event ? headline(event, who)
    : shown ? `${who} is in`
    : live.loading ? 'Connecting to your group' : 'Waiting for your group';
  const sub = !event ? (shown ? 'No sets yet' : `They join with your ${LINKUP_NAME} code`)
    : event.kind === 'finish' ? `${plural(p.sets ?? 0, 'set')} logged`
    : event.kind === 'pr' && p.exercise === lift ? 'Match it on your next set'
    : p.exercise ?? '';
  const numbers = event && event.kind !== 'finish' ? p : null;

  // The plan is the same for everyone; without one nobody has a number to get to
  const total = live.session?.plan?.exercises.reduce((n, e) => n + (e.setCount ?? 0), 0) ?? 0;
  const progress = (m: LinkUpMember) => {
    const done = m.user_id === myId ? setsDone : m.sets_done;
    const at = total > 0 ? Math.min(done + 1, total) : done + 1;
    return { at, text: m.finished_at ? 'done' : `set ${at}`, label: m.finished_at ? 'Done' : plural(done, 'set') };
  };
  const me = members.find(m => m.user_id === myId);

  const room = width - layout.dockPad * 2 - PAD * 2 - UNITS_W;
  const digits = `${numbers?.weight || ''}${numbers?.reps ?? '0'}`;
  const size = fitLine(digits, room, height < SHORT_SCREEN ? NUMBER_SHORT : NUMBER);

  return (
    <View style={[s.card, attached && { paddingBottom: PAD + CARD_OVERLAP }]}>
      <View style={s.top}>
        {shown && <PlayerAvatar id={shown.user_id} name={cards.get(shown.user_id)?.display_name ?? '?'} ring />}
        <View
          style={s.flex}
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={[`${LINKUP_NAME} is live. ${members.length} lifting. ${title}`, sub, numbers && setWords(numbers)].filter(Boolean).join('. ')}
        >
          <Txt variant="bodyStrong" numberOfLines={2}>{title}</Txt>
          {!!sub && <Txt variant="sub" numberOfLines={1} style={s.soft}>{sub}</Txt>}
        </View>
        {shown && <HypeButton onHype={onHype} />}
      </View>

      {numbers && (
        <Animated.View key={event!.id} entering={FadeIn.duration(220)} style={s.numbers} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Big size={size} black color={c.violetText} numberOfLines={1} maxFontSizeMultiplier={1}>
            {!!numbers.weight && <>{numbers.weight}<Unit size={20} bold color={SOFT}>lb</Unit><Unit size={26} color={c.violet}>× </Unit></>}
            {numbers.reps ?? '0'}<Unit size={20} bold color={SOFT}>{numbers.reps === '1' ? 'rep' : 'reps'}</Unit>
          </Big>
        </Animated.View>
      )}

      {live.error ? (
        <View style={s.lost} accessibilityLiveRegion="polite">
          <Txt variant="sub" style={[s.soft, s.flex]}>Can&apos;t reach your group right now.</Txt>
          <Button label="Try again" variant="violet" size="md" onPress={live.refresh} accessibilityLabel="Reconnect to your group" />
        </View>
      ) : others.length === 1 ? (
        <View style={s.progress}>
          <View style={s.line}>
            <Txt variant="numSm" style={s.soft} accessibilityLabel={`${who}: ${progress(others[0]).label}`}>
              {who}, {progress(others[0]).text}{total > 0 && !others[0].finished_at ? ` of ${total}` : ''}
            </Txt>
            {me && <Txt variant="numSm" style={s.soft} accessibilityLabel={`You: ${progress(me).label}`}>You, {progress(me).text}</Txt>}
          </View>
          {total > 0 && (
            <Bar value={others[0].finished_at ? 1 : progress(others[0]).at / total} color={c.violet} track={TRACK} height={9} label={`How far ${who} is`} />
          )}
        </View>
      ) : others.length > 1 && (
        <View style={[s.progress, s.group]}>
          {[...others, ...(me ? [me] : [])].map(m => {
            const name = m.user_id === myId ? 'You' : nameOf(cards.get(m.user_id));
            return (
              <Txt key={m.user_id} variant="numSm" style={s.soft} accessibilityLabel={`${name}: ${progress(m).label}`}>{name}, {progress(m).text}</Txt>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** A partner's record, hype or finish. Sits at the top of the workout and leaves by itself. */
export function PartnerToast({ event, card, onDone }: { event: LinkUpEvent; card?: PlayerCard; onDone: () => void }) {
  const s = useStyles();
  useEffect(() => {
    const t = setTimeout(onDone, TOAST_MS);
    return () => clearTimeout(t);
  }, [onDone]);

  const p = payloadOf(event);
  const sub = event.kind === 'pr' ? [p.exercise, setWords(p)].filter(Boolean).join(', ')
    : event.kind === 'finish' ? `${plural(p.sets ?? 0, 'set')} logged` : 'Keep going';
  return (
    <Animated.View
      entering={FadeInUp.springify().duration(spring.smooth.duration).dampingRatio(1)}
      exiting={FadeOut.duration(220)}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={s.toast}
    >
      <PlayerAvatar id={event.user_id} name={card?.display_name ?? '?'} />
      <View style={s.flex}>
        <Txt variant="bodyStrong" numberOfLines={2}>{headline(event, nameOf(card))}</Txt>
        <Txt variant="sub" numberOfLines={1} style={s.soft}>{sub}</Txt>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  soft: { color: SOFT },
  card: {
    borderRadius: 26, backgroundColor: c.violetDeep, paddingVertical: 14, paddingHorizontal: PAD, paddingBottom: PAD,
    boxShadow: 'inset 0px 1.5px 0px rgba(226,218,255,0.3), inset 0px 0px 0px 1px #3A2F6B',
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 48 },
  numbers: { marginTop: 18 },
  progress: { marginTop: 16 },
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, marginBottom: 8 },
  group: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 },
  lost: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 12, paddingHorizontal: PAD, borderRadius: 24,
    backgroundColor: c.violetDeep, borderWidth: 1.5, borderColor: c.violet, boxShadow: '0px 16px 34px rgba(0,0,0,0.7)',
  },
}));
