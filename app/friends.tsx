/**
 * Friends: claim an @username, share your friend code, add people, answer
 * requests and see who has been training this week.
 * Opens from an invite link too: /friends?invite=CODE
 */

import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddFriend, ClaimHandle, FriendSheet, MyCard, shareMyCode } from '@/components/social/FriendsParts';
import { FlashDock, PersonRow, rowEnter, rowExit, rowLayout, useFlash } from '@/components/social/shared';
import { Button, IconButton, Panel, SectionLabel, Txt } from '@/components/ui';
import { EmptyState, ErrorState, LoadingState, Screen, ScreenHeader } from '@/components/ui/Screen';
import { useUndoToast } from '@/components/ui/UndoToast';
import { LINKUP_NAME } from '@/constants/social';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import {
  acceptFriend, blockPlayer, fetchFriends, fetchMyIdentity, isMissingMigration, lastTrainedLabel, levelOf,
  removeFriendship, reportPlayer, suggestHandle, type FriendRow, type MyIdentity, type ReportReason,
} from '@/lib/social';
import { haptic, layout, makeStyles, space, useTheme } from '@/theme';

/** Long enough for the sheet's close animation, so the undo toast is not hidden behind it. */
const SHEET_CLOSE_MS = 350;

type Phase = 'loading' | 'ready' | 'notReady' | 'error';

export default function FriendsScreen() {
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { userId, session } = useAuth();
  const { invite } = useLocalSearchParams<{ invite?: string }>();
  const showUndo = useUndoToast();
  const [flash, showFlash] = useFlash();

  const [me, setMe] = useState<MyIdentity | null>(null);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [phase, setPhase] = useState<Phase>('loading');
  /** Rows waiting out their undo window; hidden until the delete commits or is undone. */
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [accepting, setAccepting] = useState<Set<string>>(new Set());
  const [sheetFriend, setSheetFriend] = useState<FriendRow | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const load = useCallback(async () => {
    if (!userId) { setPhase('ready'); return; }
    try {
      const [identity, list] = await Promise.all([fetchMyIdentity(userId), fetchFriends()]);
      setMe(identity);
      setFriends(list);
      setPhase('ready');
    } catch (e) {
      // 42703 = a column is missing: the same "Friends isn't set up on the server yet" case
      if (isMissingMigration(e) || (e as { code?: string })?.code === '42703') setPhase('notReady');
      // A failed refresh keeps what is already on screen; only a failed first load shows the error.
      else setPhase(p => (p === 'ready' ? p : 'error'));
    }
  }, [userId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const retry = useCallback(() => { setPhase('loading'); void load(); }, [load]);

  const visible = useMemo(() => friends.filter(f => !hidden.has(f.friendship_id)), [friends, hidden]);
  const incoming = visible.filter(f => f.status === 'pending' && f.incoming);
  const outgoing = visible.filter(f => f.status === 'pending' && !f.incoming);
  const accepted = useMemo(
    () => visible.filter(f => f.status === 'accepted')
      .sort((a, b) => b.workouts_this_week - a.workouts_this_week || b.total_xp - a.total_xp),
    [visible],
  );

  // ── Actions ────────────────────────────────────────────────────────────────

  /** Hide the row now; the real delete runs when the undo window closes. */
  const removeWithUndo = useCallback((f: FriendRow, message: string, failure: string) => {
    const id = f.friendship_id;
    const unhide = () => setHidden(h => { const n = new Set(h); n.delete(id); return n; });
    setHidden(h => new Set(h).add(id));
    showUndo({
      message,
      onUndo: unhide,
      onCommit: async () => {
        try {
          await removeFriendship(id);
          setFriends(list => list.filter(x => x.friendship_id !== id));
          unhide();
        } catch {
          unhide();
          showFlash(failure);
        }
      },
    });
  }, [showUndo, showFlash]);

  const accept = useCallback(async (f: FriendRow) => {
    setAccepting(a => new Set(a).add(f.friendship_id));
    try {
      await acceptFriend(f.friendship_id);
      haptic('success');
      await load();
    } catch {
      showFlash(`Couldn’t accept ${f.display_name}’s request. Try again.`);
    } finally {
      setAccepting(a => { const n = new Set(a); n.delete(f.friendship_id); return n; });
    }
  }, [load, showFlash]);

  const openFriend = useCallback((f: FriendRow) => { setSheetFriend(f); setSheetOpen(true); }, []);
  const closeSheet = useCallback(() => setSheetOpen(false), []);

  const linkUpNow = useCallback(() => {
    setSheetOpen(false);
    router.push('/partner');
  }, []);

  const removeFriend = useCallback((f: FriendRow) => {
    setSheetOpen(false);
    setTimeout(() => removeWithUndo(
      f, `${f.display_name} removed from friends`, `Couldn’t remove ${f.display_name}. Try again.`,
    ), SHEET_CLOSE_MS);
  }, [removeWithUndo]);

  const reportFriend = useCallback((f: FriendRow) => {
    setSheetOpen(false);
    const send = (reason: ReportReason) => {
      reportPlayer(f.id, reason)
        .then(() => Alert.alert('Report sent', 'Thanks. We will review it. You can also block this person.'))
        .catch(() => Alert.alert("Couldn't send the report", 'Check your connection and try again.'));
    };
    setTimeout(() => Alert.alert(`Report ${f.display_name}`, 'What is the problem?', [
      { text: 'Abuse or harassment', onPress: () => send('abusive') },
      { text: 'Pretending to be someone', onPress: () => send('impersonation') },
      { text: 'Inappropriate name', onPress: () => send('inappropriate_name') },
      { text: 'Something else', onPress: () => send('other') },
      { text: 'Cancel', style: 'cancel' },
    ]), SHEET_CLOSE_MS);
  }, []);

  const blockFriend = useCallback((f: FriendRow) => {
    setSheetOpen(false);
    setTimeout(() => Alert.alert(
      `Block ${f.display_name}?`,
      'They will be removed from your friends and neither of you can send the other a request.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block', style: 'destructive',
          onPress: () => {
            blockPlayer(f.id)
              .then(() => load())
              .catch(() => Alert.alert("Couldn't block this person", 'Check your connection and try again.'));
          },
        },
      ],
    ), SHEET_CLOSE_MS);
  }, [load]);

  // ── Body by state ──────────────────────────────────────────────────────────

  let body: ReactNode;
  if (!userId) {
    body = (
      <View style={s.guest}>
        <View style={s.guestIcon}><Ionicons name="people-outline" size={28} color={c.accentFg} /></View>
        <Txt variant="heading" style={s.center}>Train with friends</Txt>
        <Txt variant="body" tone="muted" style={s.center}>
          Add friends, see who is training and {LINKUP_NAME} for bonus XP.
        </Txt>
        <Button label="Create a free account" onPress={() => requireAccount(null, 'social')} style={s.stretch} />
      </View>
    );
  } else if (phase === 'loading') {
    body = <LoadingState label="Loading your friends" />;
  } else if (phase === 'notReady') {
    body = (
      <EmptyState
        icon="time-outline"
        title="Friends isn’t available yet"
        body="We’re still switching this on for your account. Check back soon."
        actionLabel="Check again"
        actionIcon="refresh"
        onAction={retry}
      />
    );
  } else if (phase === 'error' || !me) {
    body = <ErrorState title="Couldn’t load your friends" onRetry={retry} />;
  } else if (!me.handle) {
    body = (
      <ClaimHandle
        userId={userId}
        suggestion={suggestHandle(me.display_name, session?.user?.email)}
        onSaved={() => { void load(); }}
      />
    );
  } else {
    body = (
      <>
        <MyCard me={me} />
        <AddFriend myId={userId} initialQuery={invite} onAdded={() => { void load(); }} onShareCode={() => shareMyCode(me)} />

        {incoming.length > 0 && (
          <Section label={`Requests · ${incoming.length}`}>
            {incoming.map((f, i) => (
              <Animated.View key={f.friendship_id} entering={rowEnter} exiting={rowExit} layout={rowLayout}>
                <PersonRow
                  id={f.id}
                  name={f.display_name}
                  title={f.display_name}
                  sub={`@${f.handle} · Level ${levelOf(f.total_xp)}`}
                  divider={i < incoming.length - 1}
                  trailing={
                    <View style={s.actions}>
                      <IconButton
                        icon="close"
                        label={`Decline request from ${f.display_name}`}
                        onPress={() => removeWithUndo(
                          f, `Request from ${f.display_name} declined`, `Couldn’t decline ${f.display_name}’s request. Try again.`,
                        )}
                      />
                      <Button
                        label="Accept"
                        variant="secondary"
                        size="md"
                        loading={accepting.has(f.friendship_id)}
                        onPress={() => { void accept(f); }}
                        accessibilityLabel={`Accept request from ${f.display_name}`}
                      />
                    </View>
                  }
                />
              </Animated.View>
            ))}
          </Section>
        )}

        <Section label={`Friends${accepted.length ? ` · ${accepted.length}` : ''}`}>
          {accepted.length === 0 ? (
            <EmptyState
              icon="people-outline"
              title="No friends yet"
              body={`Share your code with your gym partner. Friends can ${LINKUP_NAME} with you for bonus XP.`}
              actionLabel="Share your code"
              actionIcon="share-outline"
              onAction={() => shareMyCode(me)}
            />
          ) : accepted.map((f, i) => (
            <Animated.View key={f.friendship_id} entering={rowEnter} exiting={rowExit} layout={rowLayout}>
              <PersonRow
                id={f.id}
                name={f.display_name}
                title={f.display_name}
                sub={`Level ${levelOf(f.total_xp)} · ${lastTrainedLabel(f.last_workout_at)}`}
                divider={i < accepted.length - 1}
                onPress={() => openFriend(f)}
                accessibilityLabel={`${f.display_name}, level ${levelOf(f.total_xp)}, ${lastTrainedLabel(f.last_workout_at)}, ${f.workouts_this_week} workouts this week`}
                accessibilityHint={`Opens ${LINKUP_NAME} and remove`}
                trailing={<WeekCount count={f.workouts_this_week} />}
              />
            </Animated.View>
          ))}
        </Section>

        {outgoing.length > 0 && (
          <Section label="Sent requests">
            {outgoing.map((f, i) => (
              <Animated.View key={f.friendship_id} entering={rowEnter} exiting={rowExit} layout={rowLayout}>
                <PersonRow
                  id={f.id}
                  name={f.display_name}
                  title={f.display_name}
                  sub={`@${f.handle} · Waiting for them`}
                  divider={i < outgoing.length - 1}
                  trailing={
                    <Button
                      label="Cancel"
                      variant="outline"
                      size="md"
                      onPress={() => removeWithUndo(
                        f, `Request to ${f.display_name} canceled`, `Couldn’t cancel the request to ${f.display_name}. Try again.`,
                      )}
                      accessibilityLabel={`Cancel request to ${f.display_name}`}
                    />
                  }
                />
              </Animated.View>
            ))}
          </Section>
        )}
      </>
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Friends" />
      <FlashDock flash={flash} />
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[s.content, { paddingBottom: insets.bottom + space.xxxl }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {body}
        </ScrollView>
      </KeyboardAvoidingView>

      <FriendSheet
        friend={sheetFriend}
        visible={sheetOpen}
        onClose={closeSheet}
        onLinkUp={linkUpNow}
        onRemove={removeFriend}
        onReport={reportFriend}
        onBlock={blockFriend}
      />
    </Screen>
  );
}

// ─── Small parts ───────────────────────────────────────────────────────────────

function Section({ label, children }: { label: string; children: ReactNode }) {
  const s = useStyles();
  return (
    <Animated.View layout={rowLayout} style={s.section}>
      <SectionLabel>{label}</SectionLabel>
      <Panel style={s.listPanel}>{children}</Panel>
    </Animated.View>
  );
}

/** Workouts this week, the number the list is sorted by. */
function WeekCount({ count }: { count: number }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.week}>
      <View style={s.weekText}>
        <Txt variant="num" tone={count > 0 ? 'accent' : 'muted'}>{count}</Txt>
        <Txt variant="caption" tone="muted">this week</Txt>
      </View>
      <Ionicons name="chevron-forward" size={18} color={c.textMuted} />
    </View>
  );
}

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  content: { paddingHorizontal: layout.screenPad, paddingTop: space.sm, gap: space.xl },
  center: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch', marginTop: space.lg },

  guest: { alignItems: 'center', gap: space.sm, paddingTop: space.xxl, paddingHorizontal: space.sm },
  guestIcon: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: c.panelHi,
    alignItems: 'center', justifyContent: 'center', marginBottom: space.sm,
  },

  section: { gap: space.sm },
  listPanel: { paddingVertical: 0 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  week: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  weekText: { alignItems: 'flex-end' },
}));
