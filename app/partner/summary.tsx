/**
 * Link Up summary — everyone's numbers side by side, updating live as
 * partners finish, plus the bonus XP you earned. XP is claimed again whenever
 * someone finishes, so a partner's late PR still unlocks your Double PR.
 */

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBackground } from '@/components/AppBackground';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { LINKUP_COLOR, LINKUP_GRADIENT, LINKUP_NAME, LINKUP_XP } from '@/constants/social';
import { card, color, radius, screen, space, type } from '@/constants/theme';
import { goHome } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { claimLinkUpXP, fetchMyLinkUpXP, useLinkUpLive } from '@/lib/linkUp';
import { refreshProgress } from '@/lib/progressData';
import { fetchFriends, sendFriendRequest } from '@/lib/social';

const REWARD_LABEL: Record<string, string> = {
  together:   'Finished together',
  prs:        'Your PRs',
  double_pr:  'Double PR',
  full_squad: 'Full squad',
};

const fmtVol = (v: number) => (v >= 10_000 ? `${(v / 1000).toFixed(1)}k` : v.toLocaleString());

export default function LinkUpSummary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const live = useLinkUpLive(id, userId);
  const { members, cards, loading } = live;

  const [rewards,   setRewards]   = useState<Record<string, number>>({});
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  const [requested, setRequested] = useState<Set<string>>(new Set());

  // Claim on open and every time someone else finishes
  const finishedKey = members.filter(m => m.finished_at).map(m => m.user_id).sort().join(',');
  const prevTotal = useRef(0);
  useEffect(() => {
    if (!id || !userId) return;
    (async () => {
      await claimLinkUpXP(id).catch(() => 0);
      const r = await fetchMyLinkUpXP(id, userId).catch(() => ({}));
      setRewards(r);
      const total = Object.values(r).reduce((a, b) => a + b, 0);
      if (total > prevTotal.current) {
        if (prevTotal.current > 0) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        prevTotal.current = total;
        void refreshProgress(userId);
      }
    })();
  }, [id, userId, finishedKey]);

  useEffect(() => {
    fetchFriends().then(l => setFriendIds(new Set(l.map(f => f.id)))).catch(() => {});
  }, []);

  const me       = members.find(m => m.user_id === userId);
  const others   = members.filter(m => m.user_id !== userId);
  const doublePR = !!me && me.pr_count > 0 && others.some(o => o.pr_count > 0);
  const waiting  = others.filter(o => !o.finished_at);
  const xpTotal  = Object.values(rewards).reduce((a, b) => a + b, 0);
  const topVol   = useMemo(() => Math.max(0, ...members.map(m => m.volume)), [members]);

  const nameOf = (uid: string) => (uid === userId ? 'You' : cards.get(uid)?.display_name.split(' ')[0] ?? '…');

  return (
    <View style={st.root}>
      <AppBackground />
      <SafeAreaView style={st.safe}>
        <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
          <Animated.View entering={ZoomIn.springify().damping(14)} style={st.hero}>
            <LinearGradient colors={LINKUP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.heroIcon}>
              <Ionicons name={doublePR ? 'flame' : 'people'} size={32} color="#fff" />
            </LinearGradient>
            <Text style={st.heroKicker}>{LINKUP_NAME.toUpperCase()} COMPLETE</Text>
            <Text style={st.heroTitle}>{doublePR ? 'Double PR!' : others.length ? 'Better together.' : 'Session saved.'}</Text>
            <Text style={st.heroSub}>
              {doublePR
                ? 'You and your partner both set new records today.'
                : others.length
                  ? `You trained with ${others.map(o => nameOf(o.user_id)).join(', ')}.`
                  : 'Your workout is saved.'}
            </Text>
          </Animated.View>

          {loading && !members.length ? <ActivityIndicator color={LINKUP_COLOR} /> : (
            <>
              <Text style={st.sectionLabel}>THE SQUAD</Text>
              {members.map((m, i) => {
                const c = cards.get(m.user_id);
                const isMe = m.user_id === userId;
                const canAdd = !isMe && !friendIds.has(m.user_id);
                return (
                  <Animated.View key={m.user_id} entering={FadeInDown.delay(120 + i * 80)} style={[st.memberCard, isMe && st.memberCardMe]}>
                    <View style={st.memberTop}>
                      <PlayerAvatar id={m.user_id} name={c?.display_name ?? '?'} size={40}
                        badge={m.finished_at ? (m.pr_count > 0 ? 'pr' : 'done') : undefined} />
                      <View style={{ flex: 1 }}>
                        <Text style={type.bodyStrong}>{isMe ? 'You' : c?.display_name ?? '…'}</Text>
                        <Text style={[type.secondary, !m.finished_at && { color: LINKUP_COLOR }]}>
                          {m.finished_at ? 'Finished' : 'Still lifting…'}
                        </Text>
                      </View>
                      {canAdd && (
                        requested.has(m.user_id)
                          ? <Text style={st.doneText}>Requested</Text>
                          : (
                            <Pressable style={st.addBtn} onPress={() => {
                              setRequested(p => new Set(p).add(m.user_id));
                              sendFriendRequest(m.user_id).catch(() => {});
                            }}>
                              <Ionicons name="person-add" size={13} color="#fff" />
                              <Text style={st.addText}>Add</Text>
                            </Pressable>
                          )
                      )}
                    </View>
                    <View style={st.statRow}>
                      <Stat label="Sets" value={String(m.sets_done)} />
                      <Stat label="Volume" value={`${fmtVol(m.volume)}`} unit="lbs" crown={m.volume > 0 && m.volume === topVol && members.length > 1} />
                      <Stat label="PRs" value={String(m.pr_count)} highlight={m.pr_count > 0} />
                    </View>
                  </Animated.View>
                );
              })}

              {/* XP */}
              <Text style={st.sectionLabel}>BONUS XP</Text>
              <View style={[st.card, { borderColor: 'rgba(255,214,10,0.35)' }]}>
                {Object.keys(REWARD_LABEL).filter(k => rewards[k]).map(k => (
                  <View key={k} style={st.xpRow}>
                    <Text style={type.body}>{REWARD_LABEL[k]}</Text>
                    <Text style={st.xpVal}>+{rewards[k]}</Text>
                  </View>
                ))}
                {xpTotal === 0 && (
                  <Text style={type.secondary}>
                    {others.length ? 'Calculating…' : `Bonus XP needs at least one partner who logs sets.`}
                  </Text>
                )}
                {xpTotal > 0 && (
                  <View style={[st.xpRow, st.xpTotalRow]}>
                    <Text style={type.bodyStrong}>Total</Text>
                    <Text style={st.xpTotal}>+{xpTotal} XP</Text>
                  </View>
                )}
                {waiting.length > 0 && me && me.pr_count > 0 && !rewards.double_pr && (
                  <Text style={[type.secondary, { marginTop: space.md }]}>
                    +{LINKUP_XP.doublePR} more unlocks if {waiting.map(w => nameOf(w.user_id)).join(' or ')} hits a PR before finishing.
                  </Text>
                )}
              </View>
            </>
          )}
        </ScrollView>

        <View style={st.footer}>
          <Pressable style={st.primaryBtn} onPress={() => goHome('/(tabs)')}>
            <LinearGradient colors={LINKUP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
            <Text style={st.primaryText}>Done</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

function Stat({ label, value, unit, highlight, crown }: { label: string; value: string; unit?: string; highlight?: boolean; crown?: boolean }) {
  return (
    <View style={st.stat}>
      <Text style={[st.statVal, highlight && { color: color.orange }]}>
        {value}{unit ? <Text style={st.statUnit}> {unit}</Text> : null}{crown ? ' 👑' : ''}
      </Text>
      <Text style={st.statLabel}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  content: { paddingHorizontal: screen.padX, paddingBottom: 140 },

  hero: { alignItems: 'center', paddingTop: space.xxl, paddingBottom: space.lg },
  heroIcon: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: space.lg },
  heroKicker: { ...type.label, color: LINKUP_COLOR },
  heroTitle: { ...type.display, marginTop: space.sm, textAlign: 'center' },
  heroSub: { ...type.body, textAlign: 'center', marginTop: space.sm },

  sectionLabel: { ...type.label, marginTop: space.xxl, marginBottom: space.sm },
  card: { ...card },

  memberCard: { ...card, padding: space.md, marginBottom: space.sm },
  memberCardMe: { borderColor: LINKUP_COLOR + '55' },
  memberTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  statRow: { flexDirection: 'row', marginTop: space.md, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border },
  stat: { flex: 1 },
  statVal: { fontSize: 20, fontWeight: '900', color: '#fff', fontVariant: ['tabular-nums'] },
  statUnit: { fontSize: 12, fontWeight: '700', color: color.textMuted },
  statLabel: { ...type.secondary, marginTop: 2 },

  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: space.md, height: 30, borderRadius: radius.pill, backgroundColor: LINKUP_COLOR,
  },
  addText: { fontSize: 12, fontWeight: '800', color: '#fff' },
  doneText: { fontSize: 12, fontWeight: '700', color: color.green },

  xpRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  xpVal: { fontSize: 15, fontWeight: '800', color: color.gold },
  xpTotalRow: { marginTop: space.sm, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border },
  xpTotal: { fontSize: 22, fontWeight: '900', color: color.gold },

  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: screen.padX, paddingBottom: 34, paddingTop: space.md },
  primaryBtn: { height: 56, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 16, fontWeight: '800', color: '#fff' },
});
