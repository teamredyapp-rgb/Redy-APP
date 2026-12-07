/**
 * The way into partner workouts on the Train tab. Three states: the session
 * you are in, a friend's pending invite, or the default pitch. Two separate
 * controls: open Link Up, and Friends.
 */

import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ActionButton } from '@/components/train/ActionButton';
import { Panel, Txt } from '@/components/ui';
import { LINKUP_NAME, LINKUP_XP } from '@/constants/social';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { fetchMyInvites, useActiveLinkUp, type LinkUpInvite } from '@/lib/linkUp';
import type { PlayerCard } from '@/lib/social';
import { haptic, makeStyles, space, useTheme } from '@/theme';

type Invite = LinkUpInvite & { from: PlayerCard | null };

export function LinkUpEntryCard() {
  const { c } = useTheme();
  const s = useStyles();
  const { userId } = useAuth();
  const active = useActiveLinkUp();
  const [invite, setInvite] = useState<Invite | null>(null);

  useFocusEffect(useCallback(() => {
    if (!userId) { setInvite(null); return; }
    let cancelled = false;
    fetchMyInvites(userId)
      .then(list => { if (!cancelled) setInvite(list[0] ?? null); })
      .catch(() => { /* invites are a bonus; the card still works without them */ });
    return () => { cancelled = true; };
  }, [userId]));

  const open = (path: '/partner' | '/friends') => {
    if (!requireAccount(userId, 'social')) return;
    haptic('medium');
    router.push(path);
  };

  const inviter = invite?.from?.display_name.split(' ')[0] ?? 'A friend';
  const state = active ? 'active' : invite ? 'invite' : 'idle';
  const status =
    state === 'active' ? 'Live now'
    : state === 'invite' ? 'Invite'
    : null;
  const sub =
    state === 'active' ? `You're in a session · code ${active?.code}`
    : state === 'invite' ? `${inviter} invited you to train`
    : `Live partner workouts · +${LINKUP_XP.together} XP together`;
  const mainLabel =
    state === 'active' ? 'Open session'
    : state === 'invite' ? `Join ${invite?.code}`
    : 'Start or join';

  return (
    <Panel style={s.panel}>
      <View style={s.head}>
        <View style={s.badge}>
          {state === 'invite'
            ? <Txt variant="subStrong">{(inviter[0] ?? '?').toUpperCase()}</Txt>
            : <Ionicons name="people-outline" size={22} color={c.accentFg} />}
        </View>
        <View style={s.flex}>
          <View style={s.titleRow}>
            <Txt variant="heading">{LINKUP_NAME}</Txt>
            {!!status && <Txt variant="label" tone="accent">{status}</Txt>}
          </View>
          <Animated.View key={state} entering={FadeIn}>
            <Txt variant="sub" tone="muted" numberOfLines={2} accessibilityLiveRegion="polite">{sub}</Txt>
          </Animated.View>
        </View>
      </View>

      <View style={s.actions}>
        <ActionButton
          label={mainLabel}
          variant="secondary"
          size="md"
          icon={state === 'idle' ? 'flash-outline' : 'enter-outline'}
          onPress={() => open('/partner')}
          accessibilityHint={`Opens ${LINKUP_NAME}`}
          style={s.flex}
        />
        <ActionButton
          label="Friends"
          variant="outline"
          size="md"
          icon="person-add-outline"
          onPress={() => open('/friends')}
          accessibilityHint="Find and add friends to train with"
        />
      </View>
    </Panel>
  );
}

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  panel: { gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  badge: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: c.panelHi,
    alignItems: 'center', justifyContent: 'center',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm },
}));
