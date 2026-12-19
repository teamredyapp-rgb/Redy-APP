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

import { Button, IconButton, ListRow, Panel, SectionLabel, Txt } from '@/components/ui';
import { Chip, ChipWrap } from '@/components/ui/forms';
import { LoadingState } from '@/components/ui/Screen';
import { useWorkoutPrompt } from '@/components/workout/useWorkoutPrompt';
import { LINKUP_MAX_PEOPLE, LINKUP_NAME } from '@/constants/social';
import {
  inviteFriend, joinLinkUp, leaveLinkUp, linkUpInviteLink, setActiveLinkUp, startLinkUp, useLinkUpLive,
  type LinkUpPlan,
} from '@/lib/linkUp';
import { QUICK_START_TEMPLATES } from '@/lib/quickStartTemplates';
import { fetchFriends, type FriendRow } from '@/lib/social';
import { useWorkout } from '@/lib/workoutContext';
import { haptic, layout, makeStyles, space, useTheme } from '@/theme';
import { StatusTag } from './FriendsParts';
import { SafetySheet, type SafetyTarget } from './SafetySheet';
import { PersonRow, rowEnter, rowExit, rowLayout, useFlash, FlashDock } from './shared';

/** The free kits the host can pick from; everyone gets the same exercises. */
const PLANS: (LinkUpPlan & { id: string })[] = QUICK_START_TEMPLATES.map(t => ({
  id: t.id,
  name: t.name,
  exercises: t.exercises.map(e => ({
    exId: e.exId, name: e.name, muscle: e.muscle, prevWeight: '', prevReps: '', setCount: e.sets,
  })),
}));

const firstName = (name?: string) => name?.split(' ')[0];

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
          <Panel style={s.listPanel}>
            <ListRow
              icon="swap-horizontal-outline"
              title={`Switch to session ${pendingJoin}`}
              sub={`You’ll leave this one (${code})`}
              divider={false}
              onPress={() => switchTo(pendingJoin)}
            />
          </Panel>
        )}

        {/* Code */}
        <Panel style={s.codeCard}>
          <SectionLabel>Session code</SectionLabel>
          <Txt variant="numXl" style={s.bigCode} accessibilityLabel={`Session code ${code.split('').join(' ')}`}>
            {code.slice(0, 3)} {code.slice(3)}
          </Txt>
          <Button label="Share invite" icon="share-outline" variant="secondary" size="md" onPress={share} />
        </Panel>

        {/* Who is here */}
        <Animated.View layout={rowLayout} style={s.section}>
          <SectionLabel>In this session · {members.length}/{LINKUP_MAX_PEOPLE}</SectionLabel>
          <Panel style={s.listPanel}>
            {members.map((m, i) => {
              const card = cards.get(m.user_id);
              const isMe = m.user_id === userId;
              const isHostRow = m.user_id === session?.host_id;
              const role = isHostRow ? 'Host' : card?.handle ? `@${card.handle}` : 'Joined';
              const state = !inProgress ? role
                : m.finished_at ? `${role} · Finished · ${m.sets_done} sets`
                : `${role} · ${m.sets_done} ${m.sets_done === 1 ? 'set' : 'sets'} so far`;
              return (
                <Animated.View key={m.user_id} entering={rowEnter} exiting={rowExit} layout={rowLayout}>
                  <PersonRow
                    id={m.user_id}
                    name={card?.display_name ?? (isMe ? 'You' : '?')}
                    title={isMe ? 'You' : card?.display_name ?? 'Loading…'}
                    sub={state}
                    ring={isMe ? c.accentFg : undefined}
                    badge={inProgress && m.finished_at ? 'done' : isHostRow ? 'host' : undefined}
                    divider={i < members.length - 1 || members.length < 2}
                    trailing={isMe ? undefined : (
                      <IconButton
                        icon="ellipsis-horizontal"
                        filled={false}
                        label={`Report or block ${card?.display_name ?? 'this person'}`}
                        onPress={() => setSafetyTarget({ id: m.user_id, name: card?.display_name ?? 'this person' })}
                      />
                    )}
                  />
                </Animated.View>
              );
            })}
            {members.length < 2 && (
              <Animated.View entering={rowEnter} exiting={rowExit} style={s.waitingRow}>
                <View style={s.emptyAvatar} />
                <Txt variant="sub" tone="muted" style={s.flex}>
                  Share the code. Partners join from their own phone.
                </Txt>
              </Animated.View>
            )}
          </Panel>
        </Animated.View>

        {/* Workout plan: the host picks, everyone else sees it */}
        {!inProgress && (
          <Animated.View layout={rowLayout} style={s.section}>
            <SectionLabel>Workout</SectionLabel>
            {isHost ? (
              <ChipWrap>
                <Chip label="Freestyle" selected={!plan} onPress={() => setPlan(null)} />
                {PLANS.map(p => (
                  <Chip
                    key={p.id}
                    label={p.name}
                    selected={plan?.name === p.name}
                    onPress={() => setPlan({ name: p.name, exercises: p.exercises })}
                  />
                ))}
              </ChipWrap>
            ) : (
              <Txt variant="bodyStrong">{session?.plan?.name ?? 'Host’s choice'}</Txt>
            )}
            <Txt variant="sub" tone="muted">
              {!isHost
                ? `${hostName.charAt(0).toUpperCase()}${hostName.slice(1)} picks the workout before starting. Freestyle means everyone logs whatever they’re training.`
                : plan ? 'Everyone gets the same exercises; each person logs their own weights.'
                : 'Everyone logs whatever they’re training.'}
            </Txt>
          </Animated.View>
        )}

        {/* Invite friends */}
        {invitable.length > 0 && (
          <Animated.View layout={rowLayout} style={s.section}>
            <SectionLabel>Invite friends</SectionLabel>
            <Panel style={s.listPanel}>
              {invitable.map((f, i) => (
                <Animated.View key={f.id} entering={rowEnter} exiting={rowExit} layout={rowLayout}>
                  <PersonRow
                    id={f.id}
                    name={f.display_name}
                    title={f.display_name}
                    sub={f.handle ? `@${f.handle}` : undefined}
                    divider={i < invitable.length - 1}
                    trailing={invited.has(f.id)
                      ? <StatusTag icon="checkmark-circle-outline" label="Invited" />
                      : (
                        <Button
                          label="Invite"
                          variant="secondary"
                          size="md"
                          onPress={() => invite(f)}
                          haptic="select"
                          accessibilityLabel={`Invite ${f.display_name}`}
                        />
                      )}
                  />
                </Animated.View>
              ))}
            </Panel>
          </Animated.View>
        )}

        <Button
          label={`Leave ${LINKUP_NAME}`}
          icon="exit-outline"
          variant="danger"
          size="md"
          haptic="select"
          onPress={leave}
          style={s.leave}
        />
      </ScrollView>

      {/* One action, in thumb reach */}
      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        {inProgress ? (
          <Button label="Back to workout" icon="barbell-outline" onPress={() => router.replace('/workout')} />
        ) : isHost ? (
          <>
            {!canStart && (
              <Txt variant="sub" tone="muted" style={s.center} accessibilityLiveRegion="polite">
                You need at least one partner to start.
              </Txt>
            )}
            <Button
              label={canStart ? `Start ${LINKUP_NAME} · ${members.length} people` : `Start ${LINKUP_NAME}`}
              icon="play"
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

// ─── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  content: { paddingHorizontal: layout.screenPad, paddingTop: space.sm, paddingBottom: space.xxl, gap: space.xl },

  section: { gap: space.sm },
  listPanel: { paddingVertical: 0 },

  codeCard: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  bigCode: { letterSpacing: 4 },

  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.md },
  emptyAvatar: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border },

  leave: { alignSelf: 'center' },

  footer: {
    gap: space.sm, paddingHorizontal: layout.screenPad, paddingTop: space.md,
    backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line,
  },
  waiting: { minHeight: layout.buttonLg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.accentFg },
}));
