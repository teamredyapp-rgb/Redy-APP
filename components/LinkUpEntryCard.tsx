/**
 * LinkUpEntryCard — the front door to partner workouts on the Train tab.
 * Shows a pending invite or the session you're in when there is one.
 */

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { LINKUP_COLOR, LINKUP_GRADIENT, LINKUP_NAME, LINKUP_XP } from '@/constants/social';
import { radius, space, type } from '@/constants/theme';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { fetchMyInvites, useActiveLinkUp, type LinkUpInvite } from '@/lib/linkUp';
import type { PlayerCard } from '@/lib/social';

export function LinkUpEntryCard() {
  const { userId } = useAuth();
  const active = useActiveLinkUp();
  const [invite, setInvite] = useState<(LinkUpInvite & { from: PlayerCard | null }) | null>(null);

  useFocusEffect(useCallback(() => {
    if (!userId) return;
    fetchMyInvites(userId).then(list => setInvite(list[0] ?? null)).catch(() => {});
  }, [userId]));

  const open = (path: '/partner' | '/friends') => {
    if (!requireAccount(userId, 'social')) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push(path);
  };

  const subtitle = active
    ? `You're in a session · code ${active.code}`
    : invite
      ? `${invite.from?.display_name.split(' ')[0] ?? 'A friend'} invited you to train`
      : 'Live partner workouts · bonus XP';

  return (
    <Pressable onPress={() => open('/partner')} style={({ pressed }) => [st.card, pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] }]}>
      <LinearGradient colors={['rgba(255,79,139,0.22)', 'rgba(177,79,255,0.10)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill} pointerEvents="none" />

      <View style={st.row}>
        {invite && !active
          ? <PlayerAvatar id={invite.from_id} name={invite.from?.display_name ?? '?'} size={46} />
          : (
            <LinearGradient colors={LINKUP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.icon}>
              <Ionicons name="people" size={22} color="#fff" />
            </LinearGradient>
          )}
        <View style={{ flex: 1 }}>
          <View style={st.titleRow}>
            <Text style={st.title}>{LINKUP_NAME}</Text>
            {!active && <View style={st.xpPill}><Text style={st.xpText}>+{LINKUP_XP.together} XP</Text></View>}
            {(active || invite) && <View style={st.liveDot} />}
          </View>
          <Text style={st.sub} numberOfLines={1}>{subtitle}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.55)" />
      </View>

      <View style={st.actions}>
        <View style={st.primary}>
          <Text style={st.primaryText}>{active ? 'Open session' : invite ? `Join ${invite.code}` : 'Start or join'}</Text>
        </View>
        <Pressable onPress={() => open('/friends')} style={({ pressed }) => [st.secondary, pressed && { opacity: 0.7 }]} hitSlop={6}>
          <Ionicons name="person-add-outline" size={15} color="#fff" />
          <Text style={st.secondaryText}>Friends</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: {
    borderRadius: radius.lg, overflow: 'hidden', padding: space.lg, marginBottom: space.xxl,
    borderWidth: 1, borderColor: LINKUP_COLOR + '55', backgroundColor: 'rgba(0,0,0,0.35)',
  },
  row:  { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { ...type.heading, fontSize: 19 },
  xpPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: 'rgba(255,214,10,0.16)' },
  xpText: { fontSize: 11, fontWeight: '800', color: '#ffd60a' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: LINKUP_COLOR },
  sub:   { ...type.secondary, color: 'rgba(255,255,255,0.70)', marginTop: 2 },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  primary: {
    flex: 1, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
    backgroundColor: LINKUP_COLOR,
  },
  primaryText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  secondary: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.lg, height: 42,
    borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
  },
  secondaryText: { fontSize: 14, fontWeight: '700', color: '#fff' },
});
