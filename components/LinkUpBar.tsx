/**
 * Link Up in the workout logger: the live strip (everyone's sets, who has
 * PR'd or finished, the latest moment from the group and Hype) and the toast
 * for a partner's big moments. Accent and neutrals only.
 */

import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, FadeOut } from 'react-native-reanimated';

import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PressableScale, Txt, type IconName } from '@/components/ui';
import { LINKUP_NAME } from '@/constants/social';
import type { LinkUpEvent, LinkUpEventKind, LinkUpLive } from '@/lib/linkUp';
import type { PlayerCard } from '@/lib/social';
import { layout, makeStyles, minHit, radius, space, spring, useTheme } from '@/theme';

const HYPE_COOLDOWN_MS = 3000;
const TOAST_MS = 3200;

const firstName = (c?: PlayerCard) => (c?.display_name ?? 'Partner').split(' ')[0];

const EVENT_ICON: Record<LinkUpEventKind, IconName> = {
  set: 'pulse-outline',
  pr: 'trophy-outline',
  hype: 'flame-outline',
  finish: 'checkmark-circle-outline',
};

export function describeEvent(e: LinkUpEvent, who: string): string {
  const p = e.payload as { exercise?: string; weight?: number; reps?: string; sets?: number };
  switch (e.kind) {
    case 'set': return `${who} · ${p.exercise ?? 'Set'} ${p.weight ?? 0} × ${p.reps ?? 0}`;
    case 'pr': return `${who} hit a PR · ${p.exercise ?? ''} ${p.weight ?? ''} lbs`;
    case 'hype': return `${who} sent hype`;
    case 'finish': return `${who} finished · ${p.sets ?? 0} sets`;
  }
}

export function LinkUpBar({ live, myId, onHype }: { live: LinkUpLive; myId: string; onHype: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  const { members, events, cards } = live;
  const latest = [...events].reverse().find(e => e.user_id !== myId && e.kind !== 'hype');

  // Hype can't be spammed: it rests for 3 s after each send
  const [cooling, setCooling] = useState(false);
  useEffect(() => {
    if (!cooling) return;
    const t = setTimeout(() => setCooling(false), HYPE_COOLDOWN_MS);
    return () => clearTimeout(t);
  }, [cooling]);

  const hype = () => {
    if (cooling) return;
    setCooling(true);
    onHype();
  };

  const mode = members.length >= 3 ? 'Squad' : 'Duo';

  return (
    <View style={s.bar}>
      <View style={s.top}>
        <View style={s.liveDot} />
        <View style={s.title} accessible accessibilityLabel={`${LINKUP_NAME} is live. ${members.length} lifting.`}>
          <Txt variant="label" tone="accent">{LINKUP_NAME}</Txt>
          <Txt variant="caption" tone="muted" numberOfLines={1}>{mode} · {members.length} lifting</Txt>
        </View>
        <PressableScale
          onPress={hype}
          disabled={cooling}
          haptic="light"
          accessibilityLabel={cooling ? 'Hype sent' : 'Send hype to your group'}
          style={[s.hype, cooling && s.hypeSent]}
        >
          <Ionicons name={cooling ? 'checkmark' : 'flame-outline'} size={20} color={cooling ? c.textMuted : c.accentFg} />
          <Txt variant="subStrong" tone={cooling ? 'muted' : 'text'}>{cooling ? 'Sent' : 'Hype'}</Txt>
        </PressableScale>
      </View>

      {live.error ? (
        <View style={s.status} accessibilityLiveRegion="polite">
          <Ionicons name="cloud-offline-outline" size={20} color={c.warn} />
          <Txt variant="sub" tone="muted" style={s.flex}>Can&apos;t reach your group right now.</Txt>
          <PressableScale onPress={live.refresh} accessibilityLabel="Reconnect to your group" style={s.retry}>
            <Txt variant="subStrong" tone="accent">Try again</Txt>
          </PressableScale>
        </View>
      ) : members.length === 0 ? (
        <Txt variant="sub" tone="muted" style={s.status}>{live.loading ? 'Connecting to your group…' : 'Waiting for your group'}</Txt>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.people}>
          {members.map(m => {
            const card = cards.get(m.user_id);
            const name = m.user_id === myId ? 'You' : firstName(card);
            const status = m.finished_at
              ? 'Done'
              : `${m.sets_done} set${m.sets_done === 1 ? '' : 's'}${m.pr_count > 0 ? ` · ${m.pr_count} PR` : ''}`;
            return (
              <View key={m.user_id} style={s.person} accessible accessibilityLabel={`${name}: ${status}`}>
                <PlayerAvatar
                  id={m.user_id}
                  name={card?.display_name ?? name}
                  size={36}
                  badge={m.finished_at ? 'done' : m.pr_count > 0 ? 'pr' : undefined}
                />
                <View>
                  <Txt variant="subStrong" numberOfLines={1} style={s.personName}>{name}</Txt>
                  <Txt variant="caption" tone="muted">{status}</Txt>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      {latest && (
        <Animated.View key={latest.id} entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} style={s.ticker}>
          <Ionicons name={EVENT_ICON[latest.kind]} size={18} color={c.accentFg} />
          <Txt variant="sub" tone="muted" numberOfLines={1} style={s.flex}>
            {describeEvent(latest, firstName(cards.get(latest.user_id)))}
          </Txt>
        </Animated.View>
      )}
    </View>
  );
}

/** A partner's PR, hype or finish. Sits in the logger's toast stack and leaves after about 3 s. */
export function PartnerToast({ event, card, onDone }: { event: LinkUpEvent; card?: PlayerCard; onDone: () => void }) {
  const s = useStyles();
  useEffect(() => {
    const t = setTimeout(onDone, TOAST_MS);
    return () => clearTimeout(t);
  }, [onDone]);

  const kicker = event.kind === 'pr' ? 'Partner PR' : event.kind === 'hype' ? 'Hype' : 'Finished';
  return (
    <Animated.View
      entering={FadeInUp.springify().duration(spring.smooth.duration).dampingRatio(1)}
      exiting={FadeOut.duration(220)}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={s.toast}
    >
      <PlayerAvatar id={event.user_id} name={card?.display_name ?? '?'} size={36} />
      <View style={s.flex}>
        <Txt variant="label" tone="accent">{kicker}</Txt>
        <Txt variant="bodyStrong" numberOfLines={2}>{describeEvent(event, firstName(card))}</Txt>
        {event.kind === 'pr' && <Txt variant="sub" tone="muted">Match it on your next set</Txt>}
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles(c => ({
  bar: {
    marginHorizontal: layout.screenPad, marginBottom: space.md,
    paddingVertical: space.sm, borderRadius: radius.lg, backgroundColor: c.panel,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent },
  title: { flex: 1 },
  hype: {
    minHeight: minHit, flexDirection: 'row', alignItems: 'center', gap: space.xs,
    paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: c.border,
  },
  hypeSent: { borderColor: c.line },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm },
  retry: { minHeight: minHit, justifyContent: 'center', paddingHorizontal: space.sm },
  people: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.xl },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  personName: { maxWidth: 110 },
  ticker: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    marginTop: space.sm, marginHorizontal: space.lg, paddingTop: space.sm,
    borderTopWidth: 1, borderTopColor: c.line,
  },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    padding: space.md, borderRadius: radius.md, borderWidth: 1,
    backgroundColor: c.panelHi, borderColor: c.border,
  },
  flex: { flex: 1 },
}));
