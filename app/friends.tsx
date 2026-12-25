/**
 * Friends: your @username and friend code, adding people, answering requests, and who
 * trained how often this week. Opens from an invite link too: /friends?invite=CODE
 */

import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddFriend, ClaimHandle, FriendSheet, GuestFriends, MyCard, NoFriends, shareMyCode } from '@/components/social/FriendsParts';
import { SafetySheet, type SafetyTarget } from '@/components/social/SafetySheet';
import { FlashDock, PersonRow, rowEnter, rowExit, rowLayout, useFlash } from '@/components/social/shared';
import { Button, IconButton } from '@/components/ui';
import { Big, SectionTitle } from '@/components/ui/figures';
import { BottomShade, EmptyState, ErrorState, LoadingState, Screen, ScreenHeader } from '@/components/ui/Screen';
import { useUndoToast } from '@/components/ui/UndoToast';
import { useAuth } from '@/lib/authContext';
import { refreshCircle, useCircle } from '@/lib/circle';
import {
  acceptFriend, fetchFriends, fetchMyIdentity, isMissingMigration, lastTrainedLabel, levelOf,
  removeFriendship, suggestHandle, type FriendRow, type MyIdentity,
} from '@/lib/social';
import { haptic, layout, makeStyles, useTheme } from '@/theme';

/** Long enough for the sheet's close animation, so the undo toast is not hidden behind it. */
const SHEET_CLOSE_MS = 350;
const ROW = 68;
/** A week of workouts, one a day. */
const WEEK = 7;

type Phase = 'loading' | 'ready' | 'notReady' | 'error';

export default function FriendsScreen() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { userId, session } = useAuth();
  const { invite } = useLocalSearchParams<{ invite?: string }>();
  const showUndo = useUndoToast();
  const [flash, showFlash] = useFlash();
  const { friends: storytellers } = useCircle(userId);

  const [me, setMe] = useState<MyIdentity | null>(null);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [phase, setPhase] = useState<Phase>('loading');
  /** Rows waiting out their undo window; hidden until the delete commits or is undone. */
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [accepting, setAccepting] = useState<Set<string>>(new Set());
  const [sheetFriend, setSheetFriend] = useState<FriendRow | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [safetyTarget, setSafetyTarget] = useState<SafetyTarget | null>(null);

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

  useFocusEffect(useCallback(() => { void load(); void refreshCircle(userId); }, [load, userId]));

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

  const removeFriend = useCallback((f: FriendRow) => {
    setSheetOpen(false);
    setTimeout(() => removeWithUndo(
      f, `${f.display_name} removed from friends`, `Couldn’t remove ${f.display_name}. Try again.`,
    ), SHEET_CLOSE_MS);
  }, [removeWithUndo]);

  const safetyFromSheet = useCallback((f: FriendRow) => {
    setSheetOpen(false);
    setTimeout(() => setSafetyTarget({ id: f.id, name: f.display_name }), SHEET_CLOSE_MS);
  }, []);

  const onBlocked = useCallback((id: string) => {
    setFriends(list => list.filter(x => x.id !== id));
    void load();
  }, [load]);

  // ── What is on screen ──────────────────────────────────────────────────────

  const ringOf = (id: string) => {
    const story = storytellers.find(t => t.id === id);
    return story?.seen ? 'seen' : !!story;
  };
  const sheets = (
    <>
      <FriendSheet hasStory={!!sheetFriend && !!ringOf(sheetFriend.id)} friend={sheetFriend} visible={sheetOpen} onClose={closeSheet} onRemove={removeFriend} onSafety={safetyFromSheet} />
      <SafetySheet target={safetyTarget} onClose={() => setSafetyTarget(null)} onBlocked={onBlocked} />
    </>
  );

  if (!userId) return <GuestFriends />;
  if (phase !== 'ready' || !me) {
    return (
      <Screen>
        <ScreenHeader title="Friends" />
        {phase === 'loading' ? <LoadingState label="Loading your friends" />
          : phase === 'notReady' ? (
            <EmptyState
              icon="time-outline"
              title="Friends isn’t available yet"
              body="We’re still switching this on for your account. Check back soon."
              actionLabel="Check again"
              actionIcon="refresh"
              onAction={retry}
            />
          ) : <ErrorState title="Couldn’t load your friends" onRetry={retry} />}
      </Screen>
    );
  }
  if (!me.handle) {
    return <ClaimHandle userId={userId} suggestion={suggestHandle(me.display_name, session?.user?.email)} onSaved={() => { void load(); }} />;
  }

  const search = <AddFriend myId={userId} initialQuery={invite} onAdded={() => { void load(); }} onShareCode={() => shareMyCode(me)} />;
  if (visible.length === 0) return <><NoFriends me={me} search={search} />{sheets}</>;

  return (
    <Screen>
      <ScreenHeader title="Friends" />
      <FlashDock flash={flash} />
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: layout.screenPad, paddingBottom: insets.bottom + 60 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <MyCard me={me} />
          {search}

          {incoming.length > 0 && (
            <Section title="Wants to add you">
              {incoming.map((f, i) => (
                <Person key={f.friendship_id}>
                  <PersonRow
                    first={i === 0}
                    id={f.id}
                    name={f.display_name}
                    sub={`@${f.handle}`}
                    onPress={() => setSafetyTarget({ id: f.id, name: f.display_name })}
                    accessibilityLabel={`${f.display_name} wants to add you. Level ${levelOf(f.total_xp)}`}
                    accessibilityHint="Report or block them"
                    right={
                      <View style={s.answer}>
                        <IconButton
                          icon="close"
                          label={`Decline request from ${f.display_name}`}
                          onPress={() => removeWithUndo(
                            f, `Request from ${f.display_name} declined`, `Couldn’t decline ${f.display_name}’s request. Try again.`,
                          )}
                        />
                        <Button
                          label="Accept"
                          variant="people"
                          size="md"
                          loading={accepting.has(f.friendship_id)}
                          onPress={() => { void accept(f); }}
                          accessibilityLabel={`Accept request from ${f.display_name}`}
                        />
                      </View>
                    }
                  />
                </Person>
              ))}
            </Section>
          )}

          {accepted.length > 0 && (
            <Section title="Friends" note="Workouts this week">
              {accepted.map((f, i) => (
                <Person key={f.friendship_id}>
                  <PersonRow
                    chevron
                    ring={ringOf(f.id)}
                    first={i === 0}
                    minHeight={ROW}
                    id={f.id}
                    name={f.display_name}
                    sub={`Level ${levelOf(f.total_xp)}, ${lastTrainedLabel(f.last_workout_at)}`}
                    onPress={() => openFriend(f)}
                    accessibilityLabel={`${f.display_name}, level ${levelOf(f.total_xp)}, ${lastTrainedLabel(f.last_workout_at)}, ${f.workouts_this_week} workouts this week`}
                    accessibilityHint="Opens what you can do together"
                    right={<WeekCount count={f.workouts_this_week} />}
                  />
                </Person>
              ))}
            </Section>
          )}

          {outgoing.length > 0 && (
            <Section title="You asked">
              {outgoing.map((f, i) => (
                <Person key={f.friendship_id}>
                  <PersonRow
                    first={i === 0}
                    id={f.id}
                    name={f.display_name}
                    sub={`@${f.handle}, no answer yet`}
                    right={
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
                </Person>
              ))}
            </Section>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <BottomShade />
      {sheets}
    </Screen>
  );
}

// ─── Small parts ───────────────────────────────────────────────────────────────

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <Animated.View layout={rowLayout}>
      <SectionTitle note={note}>{title}</SectionTitle>
      {children}
    </Animated.View>
  );
}

const Person = ({ children }: { children: ReactNode }) => (
  <Animated.View entering={rowEnter} exiting={rowExit} layout={rowLayout}>{children}</Animated.View>
);

/** Workouts this week, the number the list is sorted by, and a dot for each. */
function WeekCount({ count }: { count: number }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <Big size={26} line={0.95} color={count ? undefined : QUIET}>{count}</Big>
      <View style={s.pips}>
        {Array.from({ length: WEEK }, (_, i) => <View key={i} style={[s.pip, { backgroundColor: i < count ? c.violet : PIP_OFF }]} />)}
      </View>
    </View>
  );
}

const QUIET = '#6A6A73';
const PIP_OFF = '#2A2A30';

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  answer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pips: { flexDirection: 'row', gap: 3, marginTop: 5 },
  pip: { width: 7, height: 7, borderRadius: 4 },
}));
