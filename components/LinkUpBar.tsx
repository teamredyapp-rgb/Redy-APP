/**
 * LinkUpBar — the live strip at the top of the workout screen during a Link Up:
 * everyone's set count, who's PR'd, who's done, the latest moment from the
 * group, and a hype button.
 */

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { LINKUP_COLOR, LINKUP_NAME } from '@/constants/social';
import type { LinkUpEvent, LinkUpLive } from '@/lib/linkUp';
import type { PlayerCard } from '@/lib/social';

const firstName = (c?: PlayerCard) => (c?.display_name ?? 'Partner').split(' ')[0];

export function describeEvent(e: LinkUpEvent, who: string): string {
  const p = e.payload as { exercise?: string; weight?: number; reps?: string; sets?: number };
  switch (e.kind) {
    case 'set':    return `${who} · ${p.exercise ?? 'Set'} ${p.weight ?? 0} × ${p.reps ?? 0}`;
    case 'pr':     return `${who} hit a PR · ${p.exercise ?? ''} ${p.weight ?? ''} lbs`;
    case 'hype':   return `${who} sent hype 🔥`;
    case 'finish': return `${who} finished · ${p.sets ?? 0} sets`;
  }
}

export function LinkUpBar({
  live, myId, onHype, accent = LINKUP_COLOR,
}: {
  live: LinkUpLive;
  myId: string;
  onHype: () => void;
  /** Group colour: blue for a duo, green for a squad. */
  accent?: string;
}) {
  const { members, events, cards } = live;
  const latest = [...events].reverse().find(e => e.user_id !== myId && e.kind !== 'hype');

  // Hype button: little bounce + 3 s cooldown so it can't be spammed
  const [cooling, setCooling] = useState(false);
  const scale = useSharedValue(1);
  const hypeStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const hype = () => {
    if (cooling) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    scale.value = withSequence(withTiming(1.25, { duration: 90 }), withSpring(1, { damping: 8 }));
    setCooling(true);
    setTimeout(() => setCooling(false), 3000);
    onHype();
  };

  return (
    <View style={[bS.card, { borderColor: accent + '70', backgroundColor: accent + '12' }]}>
      <View style={bS.topRow}>
        <View style={[bS.liveDot, { backgroundColor: accent }]} />
        <Text style={[bS.title, { color: accent }]}>{LINKUP_NAME.toUpperCase()}</Text>
        <Text style={bS.count}>· {members.length >= 3 ? 'Squad' : 'Duo'} · {members.length} lifting</Text>
        <View style={{ flex: 1 }} />
        <Animated.View style={hypeStyle}>
          <Pressable
            onPress={hype}
            style={({ pressed }) => [bS.hypeBtn, (pressed || cooling) && { opacity: 0.55 }]}
            accessibilityLabel="Send hype to your group"
          >
            <Text style={bS.hypeEmoji}>🔥</Text>
            <Text style={bS.hypeText}>Hype</Text>
          </Pressable>
        </Animated.View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={bS.people}>
        {members.map(m => {
          const card = cards.get(m.user_id);
          const name = m.user_id === myId ? 'You' : firstName(card);
          return (
            <View key={m.user_id} style={bS.person}>
              <PlayerAvatar
                id={m.user_id}
                name={card?.display_name ?? name}
                size={34}
                badge={m.finished_at ? 'done' : m.pr_count > 0 ? 'pr' : undefined}
              />
              <View>
                <Text style={bS.personName} numberOfLines={1}>{name}</Text>
                <Text style={bS.personSets}>
                  {m.finished_at ? 'Done' : `${m.sets_done} set${m.sets_done === 1 ? '' : 's'}`}
                  {m.pr_count > 0 ? ` · ${m.pr_count} PR` : ''}
                </Text>
              </View>
            </View>
          );
        })}
      </ScrollView>

      {latest && (
        <Animated.View key={latest.id} entering={FadeInDown.duration(220)} exiting={FadeOut} style={bS.ticker}>
          <Ionicons
            name={latest.kind === 'pr' ? 'flame' : latest.kind === 'finish' ? 'checkmark-circle' : 'pulse'}
            size={13}
            color={latest.kind === 'pr' ? '#ff9500' : accent}
          />
          <Text style={bS.tickerText} numberOfLines={1}>
            {describeEvent(latest, firstName(cards.get(latest.user_id)))}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}

/** Big moments from partners (PR, hype, finish) — slides in from the top. */
export function PartnerToast({ event, card }: { event: LinkUpEvent; card?: PlayerCard }) {
  const [visible, setVisible] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    timer.current = setTimeout(() => setVisible(false), 3200);
    return () => clearTimeout(timer.current);
  }, []);
  if (!visible) return null;

  const isPR = event.kind === 'pr';
  return (
    <Animated.View entering={FadeInDown.springify().damping(16)} exiting={FadeOut} style={[tS.toast, isPR && tS.toastPR]}>
      <PlayerAvatar id={event.user_id} name={card?.display_name ?? '?'} size={30} />
      <View style={{ flex: 1 }}>
        <Text style={tS.kicker}>{isPR ? 'PARTNER PR' : event.kind === 'hype' ? 'HYPE' : 'FINISHED'}</Text>
        <Text style={tS.text} numberOfLines={2}>{describeEvent(event, firstName(card))}</Text>
      </View>
      {isPR && <Text style={tS.cta}>Match it 💪</Text>}
    </Animated.View>
  );
}

const bS = StyleSheet.create({
  card: {
    marginHorizontal: 16, marginBottom: 12,
    borderRadius: 18, borderWidth: 1, borderColor: LINKUP_COLOR + '45',
    backgroundColor: 'rgba(255,79,139,0.07)',
    paddingTop: 10, paddingBottom: 10,
  },
  topRow:  { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, marginBottom: 8, gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: LINKUP_COLOR },
  title:   { fontSize: 11, fontWeight: '800', color: LINKUP_COLOR, letterSpacing: 1.4 },
  count:   { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.60)' },
  hypeBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14,
    backgroundColor: 'rgba(255,149,0,0.16)', borderWidth: 1, borderColor: 'rgba(255,149,0,0.35)',
  },
  hypeEmoji: { fontSize: 12 },
  hypeText:  { fontSize: 12, fontWeight: '800', color: '#ffb340' },
  people:    { paddingHorizontal: 14, gap: 16 },
  person:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  personName: { fontSize: 13, fontWeight: '700', color: '#ffffff', maxWidth: 90 },
  personSets: { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.45)', marginTop: 1 },
  ticker: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: 10, marginHorizontal: 14, paddingTop: 9,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.10)',
  },
  tickerText: { flex: 1, fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.70)' },
});

const tS = StyleSheet.create({
  toast: {
    position: 'absolute', top: 58, left: 16, right: 16, zIndex: 50,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    padding: 12, borderRadius: 16,
    backgroundColor: 'rgba(20,10,26,0.96)', borderWidth: 1, borderColor: LINKUP_COLOR + '66',
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 6 },
  },
  toastPR: { borderColor: 'rgba(255,149,0,0.7)' },
  kicker:  { fontSize: 10, fontWeight: '800', letterSpacing: 1.2, color: LINKUP_COLOR },
  text:    { fontSize: 14, fontWeight: '700', color: '#ffffff', marginTop: 1 },
  cta:     { fontSize: 12, fontWeight: '800', color: '#ffb340' },
});
