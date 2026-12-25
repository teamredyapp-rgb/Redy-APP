/**
 * The way into partner workouts on the Train tab. Three states: the session
 * you are in, a friend's pending invite, or the default pitch. Two separate
 * controls: open Link Up, and Friends.
 */

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { buttonLook, PressableScale, Txt } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { LINKUP_NAME, LINKUP_XP } from '@/constants/social';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { fetchMyInvites, useActiveLinkUp, type LinkUpInvite } from '@/lib/linkUp';
import { fetchFriends, initials, type PlayerCard } from '@/lib/social';
import { bigType, haptic, layout, makeStyles, useTheme } from '@/theme';

type Invite = LinkUpInvite & { from: PlayerCard | null };

/** Three friends at most, overlapping: enough to say who is there. */
const FACES = 3;
const FACE_FILL = ['#3A2A78', '#2C2462', '#45307E'];

export function LinkUpEntryCard() {
  const { c } = useTheme();
  const s = useStyles();
  const { userId } = useAuth();
  const active = useActiveLinkUp();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [friends, setFriends] = useState<string[]>([]);

  useFocusEffect(useCallback(() => {
    if (!userId) { setInvite(null); setFriends([]); return; }
    let cancelled = false;
    fetchMyInvites(userId)
      .then(list => { if (!cancelled) setInvite(list[0] ?? null); })
      .catch(() => { /* invites are a bonus; the card still works without them */ });
    fetchFriends()
      .then(list => { if (!cancelled) setFriends(list.filter(f => f.status === 'accepted').slice(0, FACES).map(f => initials(f.display_name))); })
      .catch(() => { /* the button says Friends either way */ });
    return () => { cancelled = true; };
  }, [userId]));

  const open = (path: '/partner' | '/friends') => {
    if (!requireAccount(userId, 'social')) return;
    haptic('medium');
    router.push(path);
  };

  const inviter = invite?.from?.display_name.split(' ')[0] ?? 'A friend';
  const state = active ? 'active' : invite ? 'invite' : 'idle';
  const note = state === 'active' ? 'Live now' : `+${LINKUP_XP.together} XP together`;
  const sub =
    state === 'active' ? `You're in a session. Code ${active?.code}.`
    : state === 'invite' ? `${inviter} invited you to train.`
    : 'Live partner workouts.';
  const mainLabel =
    state === 'active' ? 'Open session'
    : state === 'invite' ? `Join ${invite?.code}`
    : 'Start or join';
  const look = buttonLook(c, 'violet', 'md');

  return (
    <View style={s.card}>
      <View style={s.top}>
        <Big size={26} black color={c.violet} accessibilityRole="header">{LINKUP_NAME}</Big>
        <Txt variant="subStrong" style={{ color: c.violetText }}>{note}</Txt>
      </View>
      <Animated.View key={state} entering={FadeIn}>
        <Txt variant="sub" accessibilityLiveRegion="polite" style={s.sub}>{sub}</Txt>
      </Animated.View>
      <View style={s.buttons}>
        <PressableScale
          onPress={() => open('/partner')}
          accessibilityLabel={mainLabel}
          accessibilityHint={`Opens ${LINKUP_NAME}`}
          style={[look.box, s.button]}
        >
          <Txt variant="subStrong" style={{ color: c.violetText }}>{mainLabel}</Txt>
        </PressableScale>
        <PressableScale
          onPress={() => open('/friends')}
          accessibilityLabel="Friends"
          accessibilityHint="Find and add friends to train with"
          style={[look.box, s.button, { backgroundColor: 'transparent' }]}
        >
          {friends.length > 0 && (
            <View style={{ flexDirection: 'row' }}>
              {friends.map((name, i) => (
                <View key={i} style={[s.face, { backgroundColor: FACE_FILL[i % FACES], marginLeft: i ? -7 : 0 }]}>
                  <Text maxFontSizeMultiplier={1} style={s.faceText}>{name}</Text>
                </View>
              ))}
            </View>
          )}
          <Txt variant="subStrong" tone="violet">Friends</Txt>
        </PressableScale>
      </View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  card: {
    marginHorizontal: layout.dockPad, marginBottom: 10, borderRadius: 22, paddingVertical: 13, paddingHorizontal: 15,
    backgroundColor: c.violetPanel, borderWidth: 1, borderColor: c.violetPanelBorder,
  },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 10 },
  sub: { color: '#D3CCEE', marginTop: 4 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  button: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16 },
  face: {
    minWidth: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: c.violetFill, paddingHorizontal: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  faceText: { ...bigType(13, { black: true }), color: c.violetText },
}));
