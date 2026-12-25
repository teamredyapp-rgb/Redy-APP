/**
 * The Link Up lobby: the session code to share, who is here, the workout the
 * host picks, friends to invite, and one action at the bottom (Start for the
 * host, a waiting line for everyone else, Back to workout once it is running).
 * It follows the session live: when it ends this falls back to the start
 * screen, and when the host starts everyone drops into the workout.
 */

import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, Share, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { plural } from '@/components/train/format';
import { Button, Icon, IconButton, Txt } from '@/components/ui';
import { Big, Row, RowIcon, SectionTitle } from '@/components/ui/figures';
import { Chip } from '@/components/ui/forms';
import { LoadingState } from '@/components/ui/Screen';
import { useWorkoutPrompt } from '@/components/workout/useWorkoutPrompt';
import { LINKUP_MAX_PEOPLE, LINKUP_NAME } from '@/constants/social';
import {
  inviteFriend, joinLinkUp, leaveLinkUp, linkUpInviteLink, setActiveLinkUp, startLinkUp, useLinkUpLive,
  type LinkUpPlan,
} from '@/lib/linkUp';
import { QUICK_START_TEMPLATES } from '@/lib/quickStartTemplates';
import { fetchFriends, levelOf, type FriendRow } from '@/lib/social';
import { useWorkout } from '@/lib/workoutContext';
import { haptic, layout, makeStyles, minHit, space, useTheme } from '@/theme';
import { SafetySheet, type SafetyTarget } from './SafetySheet';
import { firstName, FlashDock, PersonRow, rowEnter, rowExit, rowLayout, useFlash } from './shared';

const ROW = 70;

/** The free kits the host can pick from; everyone gets the same exercises. */
const PLANS: (LinkUpPlan & { id: string })[] = QUICK_START_TEMPLATES.map(t => ({
  id: t.id,
  name: t.name,
  exercises: t.exercises.map(e => ({
    exId: e.exId, name: e.name, muscle: e.muscle, prevWeight: '', prevReps: '', setCount: e.sets,
  })),
}));

/** Somebody is in. */
function Here({ me }: { me: boolean }) {
  const { c } = useTheme();
  const s = useStyles();
  return <View style={[s.here, { backgroundColor: me ? c.accent : c.violet }]}><Icon name="checkmark" size={22} color="#000000" /></View>;
}

export function LinkUpLobby({ userId, sid, code, pendingJoin }: {
  userId: string; sid: string; code: string; pendingJoin?: string;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const [flash, showFlash] = useFlash();
  const { ask, prompt } = useWorkoutPrompt();

  const { session, members, cards, loading, error, refresh } = useLinkUpLive(sid, userId);
  const { loadTemplate, startWorkout, confirmStartNew, isActive } = useWorkout();

  const isHost = session?.host_id === userId;
  const me = members.find(m => m.user_id === userId);
  const hostName = firstName(session ? cards.get(session.host_id)?.display_name : undefined) ?? 'the host';
  const inProgress = session?.status === 'active';

  const [plan, setPlan] = useState<LinkUpPlan | null>(null);
  const [starting, setStarting] = useState(false);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [safetyTarget, setSafetyTarget] = useState<SafetyTarget | null>(null);

  useEffect(() => {
    fetchFriends().then(list => setFriends(list.filter(f => f.status === 'accepted'))).catch(() => {});
  }, []);

  // Session gone (ended, or you were removed): back to the start screen
  useEffect(() => {
    if (!loading && (error || session?.status === 'ended' || (session && !me))) setActiveLinkUp(null);
  }, [loading, error, session, me]);

  // Host pressed Start: everyone drops into the workout, once
  const launched = useRef(false);
  useEffect(() => {
    if (!session || session.status !== 'active' || launched.current || me?.finished_at) return;
    launched.current = true;
    haptic('success');
    const go = () => {
      if (session.plan?.exercises?.length) loadTemplate(session.plan.exercises, session.plan.name, null);
      else startWorkout();
      router.replace('/workout');
    };
    // Already mid-workout (came back to the lobby)? Stay here; the footer offers Back to workout.
    if (!isActive) confirmStartNew(go);
  }, [session, me?.finished_at, isActive, loadTemplate, startWorkout, confirmStartNew]);

  const share = () => {
    void Share.share({ message: `${LINKUP_NAME} with me on Redy. Code: ${code}\n${linkUpInviteLink(code)}` });
  };

  const start = async () => {
    if (!session) return;
    setStarting(true);
    try {
      await startLinkUp(sid, plan);
    } catch {
      showFlash('Couldn’t start. Check your connection, then try again.');
      setStarting(false);
    }
  };

  const leave = () => {
    ask(
      `Leave this ${LINKUP_NAME}?`,
      isHost && members.length > 1
        ? 'Your partners can keep going without you.'
        : 'You’ll go back to the start screen.',
      [
        { text: 'Stay', style: 'cancel' },
        { text: 'Leave', style: 'destructive', onPress: () => { void leaveLinkUp(sid, userId); } },
      ],
    );
  };

  const switchTo = (newCode: string) => {
    Alert.alert(`Switch to session ${newCode}?`, `You’ll leave your current ${LINKUP_NAME} (${code}).`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Switch',
        onPress: async () => {
          await leaveLinkUp(sid, userId);
          // This screen is gone by now, so the failure has to be a dialog
          joinLinkUp(newCode).catch(() => Alert.alert('Couldn’t join', 'That code may have expired.'));
        },
      },
    ]);
  };

  const invite = (f: FriendRow) => {
    setInvited(p => new Set(p).add(f.id));
    inviteFriend(sid, userId, f.id).catch(() => {
      setInvited(p => { const n = new Set(p); n.delete(f.id); return n; });
      showFlash(`Couldn’t invite ${firstName(f.display_name)}. Try again.`);
    });
  };

  const invitable = useMemo(
    () => friends.filter(f => !members.some(m => m.user_id === f.id)),
    [friends, members],
  );

  // Drop the blocked person from the invite list and reload. The effect above leaves
  // the Link Up only if the server removed you, which it does only in the lobby.
  const onBlocked = useCallback((id: string) => {
    setFriends(list => list.filter(f => f.id !== id));
    refresh();
  }, [refresh]);

  if (loading && !session) return <LoadingState label={`Opening your ${LINKUP_NAME}`} />;

  const canStart = members.length >= 2;

  return (
    <View style={s.flex}>
      <FlashDock flash={flash} />
      <SafetySheet target={safetyTarget} onClose={() => setSafetyTarget(null)} onBlocked={onBlocked} />
      {prompt}
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {!!pendingJoin && pendingJoin !== code && (
          <Row
            first chevron
            lead={<RowIcon name="swap-horizontal-outline" />}
            title={`Switch to session ${pendingJoin}`}
            sub={`You’ll leave this one (${code})`}
            onPress={() => switchTo(pendingJoin)}
          />
        )}

        <View style={s.codeRow}>
          <View style={s.flex}>
            <Txt variant="numSm" tone="muted" style={{ marginBottom: 8 }}>Your partner types this code</Txt>
            <Big
              size={88} black line={0.8} color={c.violet} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}
              style={{ letterSpacing: 2 }}
              accessibilityLabel={`Session code ${code.split('').join(' ')}`}
            >
              {code.slice(0, 3)} {code.slice(3)}
            </Big>
          </View>
          <IconButton icon="share-outline" label="Share invite" onPress={share} />
        </View>

        <Animated.View layout={rowLayout}>
          <SectionTitle note={`${members.length} of ${LINKUP_MAX_PEOPLE}`}>Here now</SectionTitle>
          {members.map((m, i) => {
            const card = cards.get(m.user_id);
            const isMe = m.user_id === userId;
            const name = card?.display_name ?? 'this person';
            const state = m.user_id === session?.host_id ? 'Host'
              : [card && `Level ${levelOf(card.total_xp)}`, !inProgress && 'joined'].filter(Boolean).join(', ');
            const soFar = m.finished_at ? `finished, ${plural(m.sets_done, 'set')}` : `${plural(m.sets_done, 'set')} so far`;
            return (
              <Animated.View key={m.user_id} entering={rowEnter} exiting={rowExit} layout={rowLayout}>
                <PersonRow
                  first={i === 0}
                  minHeight={ROW}
                  id={m.user_id}
                  name={card?.display_name ?? (isMe ? 'You' : '?')}
                  title={isMe ? 'You' : card?.display_name ?? 'Loading'}
                  sub={inProgress ? [state, soFar].filter(Boolean).join(', ') : state}
                  me={isMe}
                  ring
                  right={<Here me={isMe} />}
                  {...(!isMe && {
                    onPress: () => setSafetyTarget({ id: m.user_id, name }),
                    accessibilityLabel: `${name}, ${state}`,
                    accessibilityHint: 'Report or block them',
                  })}
                />
              </Animated.View>
            );
          })}
          {members.length < 2 && (
            <Animated.View entering={rowEnter} exiting={rowExit} style={s.waitingRow}>
              <View style={s.emptyFace} />
              <Txt variant="sub" tone="muted" style={s.flex}>Waiting for a partner. They join from their own phone.</Txt>
            </Animated.View>
          )}
        </Animated.View>

        {/* The host picks, everyone else sees it */}
        {!inProgress && (
          <Animated.View layout={rowLayout}>
            <SectionTitle>Workout</SectionTitle>
            {isHost ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.rail} contentContainerStyle={s.railContent}>
                <Chip label="Freestyle" selected={!plan} onPress={() => setPlan(null)} />
                {PLANS.map(p => (
                  <Chip
                    key={p.id}
                    label={p.name}
                    selected={plan?.name === p.name}
                    onPress={() => setPlan({ name: p.name, exercises: p.exercises })}
                  />
                ))}
              </ScrollView>
            ) : (
              <Txt variant="bodyStrong">{session?.plan?.name ?? 'Host’s choice'}</Txt>
            )}
            <Txt variant="sub" tone="muted" style={isHost ? s.planNote : s.planLine}>
              {!isHost
                ? `${hostName.charAt(0).toUpperCase()}${hostName.slice(1)} picks the workout. You log your own weights.`
                : plan ? 'Same lifts for everyone. Each of you logs your own weights.'
                : 'Each of you logs whatever you are training.'}
            </Txt>
          </Animated.View>
        )}

        {invitable.length > 0 && (
          <Animated.View layout={rowLayout}>
            <SectionTitle>Invite</SectionTitle>
            {invitable.map((f, i) => (
              <Animated.View key={f.id} entering={rowEnter} exiting={rowExit} layout={rowLayout}>
                <PersonRow
                  first={i === 0}
                  id={f.id}
                  name={f.display_name}
                  sub={`Level ${levelOf(f.total_xp)}`}
                  right={invited.has(f.id)
                    ? <Txt variant="numSm" tone="muted">Invited</Txt>
                    : (
                      <Button
                        label="Invite"
                        variant="violet"
                        size="md"
                        onPress={() => invite(f)}
                        haptic="select"
                        accessibilityLabel={`Invite ${f.display_name}`}
                      />
                    )}
                />
              </Animated.View>
            ))}
          </Animated.View>
        )}

        <Button label={`Leave ${LINKUP_NAME}`} variant="danger" size="md" haptic="select" onPress={leave} style={s.leave} />
      </ScrollView>

      {/* One action, in thumb reach */}
      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}>
        {inProgress ? (
          <Button label="Back to workout" onPress={() => router.replace('/workout')} />
        ) : isHost ? (
          <>
            {!canStart && (
              <Txt variant="sub" tone="muted" style={s.hint} accessibilityLiveRegion="polite">
                You need at least one partner to start.
              </Txt>
            )}
            <Button
              label={canStart ? `Start with ${members.length} people` : `Start ${LINKUP_NAME}`}
              haptic="medium"
              disabled={!canStart}
              loading={starting}
              onPress={() => { void start(); }}
            />
          </>
        ) : (
          <View style={s.waiting} accessible accessibilityLiveRegion="polite">
            <View style={s.dot} />
            <Txt variant="bodyStrong">Waiting for {hostName} to start</Txt>
          </View>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  content: { paddingHorizontal: layout.screenPad, paddingBottom: space.xxl },
  codeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },

  here: { width: minHit, height: minHit, borderRadius: minHit / 2, alignItems: 'center', justifyContent: 'center' },
  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: ROW, borderTopWidth: 1, borderTopColor: c.line },
  emptyFace: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderStyle: 'dashed', borderColor: c.violet, opacity: 0.8 },

  rail: { flexGrow: 0, marginHorizontal: -layout.screenPad },
  railContent: { gap: 6, paddingHorizontal: layout.screenPad },
  planNote: { marginTop: 10 },
  planLine: { marginTop: 1 },
  leave: { alignSelf: 'center', marginTop: space.xxl },

  footer: { paddingHorizontal: layout.dockPad, paddingTop: 10, backgroundColor: c.bg },
  hint: { textAlign: 'center', paddingBottom: 10 },
  waiting: { minHeight: layout.buttonLg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.violet },
}));
