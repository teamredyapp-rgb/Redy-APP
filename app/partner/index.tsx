/**
 * Link Up — start or join a live partner workout, then wait in the lobby
 * until the host starts. Opens from an invite link too: /partner?join=123456
 */

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, Share, StyleSheet, Text, TextInput, View,
} from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBackground } from '@/components/AppBackground';
import { BackButton } from '@/components/BackButton';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import {
  LINKUP_COLOR, LINKUP_GRADIENT, LINKUP_MAX_PEOPLE, LINKUP_NAME, LINKUP_TAGLINE, LINKUP_XP_RULES,
} from '@/constants/social';
import { card, color, radius, screen, space, type } from '@/constants/theme';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import {
  createLinkUp, dismissInvite, fetchMyInvites, inviteFriend, joinLinkUp, leaveLinkUp,
  linkUpInviteLink, setActiveLinkUp, startLinkUp, useActiveLinkUp, useLinkUpLive,
  type LinkUpInvite, type LinkUpPlan,
} from '@/lib/linkUp';
import { QUICK_START_TEMPLATES } from '@/lib/quickStartTemplates';
import { fetchFriends, isMissingMigration, type FriendRow, type PlayerCard } from '@/lib/social';
import { useWorkout } from '@/lib/workoutContext';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const PLANS: (LinkUpPlan & { id: string; color: string })[] = QUICK_START_TEMPLATES.map(t => ({
  id: t.id, name: t.name, color: t.color,
  exercises: t.exercises.map(e => ({
    exId: e.exId, name: e.name, muscle: e.muscle, prevWeight: '', prevReps: '', setCount: e.sets,
  })),
}));

export default function PartnerScreen() {
  const { userId } = useAuth();
  const { join } = useLocalSearchParams<{ join?: string }>();
  const active = useActiveLinkUp();

  return (
    <View style={st.root}>
      <AppBackground />
      <SafeAreaView style={st.safe}>
        <View style={st.header}>
          <BackButton />
          <Text style={st.headerTitle}>{LINKUP_NAME}</Text>
          <Pressable
            style={({ pressed }) => [st.headerIcon, pressed && { opacity: 0.6 }]}
            onPress={() => router.push('/friends')}
            accessibilityLabel="Friends"
          >
            <Ionicons name="people-outline" size={20} color="#fff" />
          </Pressable>
        </View>

        {!userId ? (
          <View style={st.content}><Hero /><GuestCTA /></View>
        ) : active ? (
          <Lobby userId={userId} sid={active.sessionId} code={active.code} pendingJoin={join} />
        ) : (
          <Start userId={userId} initialCode={join} />
        )}
      </SafeAreaView>
    </View>
  );
}

// ─── Hero + rules ──────────────────────────────────────────────────────────────

function Hero() {
  return (
    <View style={st.hero}>
      <LinearGradient colors={LINKUP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.heroIcon}>
        <Ionicons name="people" size={30} color="#fff" />
      </LinearGradient>
      <Text style={st.heroTitle}>{LINKUP_NAME}</Text>
      <Text style={st.heroSub}>{LINKUP_TAGLINE} See each other&apos;s sets and PRs live, and earn bonus XP for showing up together.</Text>
    </View>
  );
}

function XPRules() {
  return (
    <View style={st.card}>
      <Text style={type.label}>BONUS XP</Text>
      {LINKUP_XP_RULES.map(r => (
        <View key={r.label} style={st.ruleRow}>
          <Ionicons name={r.icon as IoniconName} size={16} color={LINKUP_COLOR} />
          <Text style={st.ruleText}>{r.label}</Text>
          <Text style={st.ruleXP}>{r.xp}</Text>
        </View>
      ))}
    </View>
  );
}

function GuestCTA() {
  return (
    <Pressable style={[st.primaryBtn, { marginTop: space.xl }]} onPress={() => requireAccount(null, 'social')}>
      <LinearGradient colors={LINKUP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      <Text style={st.primaryText}>Create a Free Account to {LINKUP_NAME}</Text>
    </Pressable>
  );
}

// ─── Start / join ──────────────────────────────────────────────────────────────

function Start({ userId, initialCode }: { userId: string; initialCode?: string }) {
  const [code,    setCode]    = useState((initialCode ?? '').replace(/\D/g, '').slice(0, 6));
  const [busy,    setBusy]    = useState<'' | 'create' | 'join'>('');
  const [error,   setError]   = useState('');
  const [invites, setInvites] = useState<(LinkUpInvite & { from: PlayerCard | null })[]>([]);

  useFocusEffect(useCallback(() => {
    fetchMyInvites(userId).then(setInvites).catch(() => {});
  }, [userId]));

  const explain = (e: unknown) => {
    const msg = (e as Error)?.message;
    if (msg === 'not_found') setError('No live session with that code. Check the 6 digits with your partner.');
    else if (msg === 'full') setError(`That session is full (${LINKUP_MAX_PEOPLE} max).`);
    else if (isMissingMigration(e)) setError(`${LINKUP_NAME} needs a database update: run migration 003 in Supabase.`);
    else setError('Something went wrong. Check your connection.');
  };

  const create = async () => {
    setError(''); setBusy('create');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try { await createLinkUp(null); } catch (e) { explain(e); } finally { setBusy(''); }
  };

  const joinWith = async (c: string) => {
    if (c.length !== 6) { setError('Enter the 6-digit code.'); return; }
    setError(''); setBusy('join');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try { await joinLinkUp(c); } catch (e) { explain(e); } finally { setBusy(''); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={st.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Hero />

        {invites.map(inv => (
          <Animated.View key={inv.id} entering={FadeIn} style={[st.inviteRow]}>
            <PlayerAvatar id={inv.from_id} name={inv.from?.display_name ?? '?'} size={38} />
            <View style={{ flex: 1 }}>
              <Text style={type.bodyStrong}>{inv.from?.display_name ?? 'A friend'} invited you</Text>
              <Text style={type.secondary}>Code {inv.code}</Text>
            </View>
            <Pressable hitSlop={8} onPress={() => { void dismissInvite(inv.id); setInvites(p => p.filter(i => i.id !== inv.id)); }}>
              <Ionicons name="close" size={18} color="rgba(255,255,255,0.5)" />
            </Pressable>
            <Pressable style={st.smallBtn} onPress={() => joinWith(inv.code)}>
              <Text style={st.smallBtnText}>Join</Text>
            </Pressable>
          </Animated.View>
        ))}

        <Pressable
          style={({ pressed }) => [st.primaryBtn, pressed && { opacity: 0.85 }, busy && { opacity: 0.6 }]}
          onPress={create}
          disabled={!!busy}
        >
          <LinearGradient colors={LINKUP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          {busy === 'create'
            ? <ActivityIndicator color="#fff" />
            : <><Ionicons name="add-circle" size={20} color="#fff" /><Text style={st.primaryText}>Start a {LINKUP_NAME}</Text></>}
        </Pressable>

        <View style={st.orRow}>
          <View style={st.orLine} /><Text style={st.orText}>or join with a code</Text><View style={st.orLine} />
        </View>

        <View style={st.joinRow}>
          <TextInput
            style={st.codeInput}
            value={code}
            onChangeText={t => { setCode(t.replace(/\D/g, '').slice(0, 6)); setError(''); }}
            placeholder="000000"
            placeholderTextColor="rgba(255,255,255,0.20)"
            keyboardType="number-pad"
            maxLength={6}
            returnKeyType="go"
            onSubmitEditing={() => joinWith(code)}
            selectionColor={LINKUP_COLOR}
            textContentType="oneTimeCode"
          />
          <Pressable
            style={({ pressed }) => [st.joinBtn, code.length === 6 && st.joinBtnReady, pressed && { opacity: 0.8 }]}
            onPress={() => joinWith(code)}
            disabled={!!busy}
          >
            {busy === 'join' ? <ActivityIndicator color="#fff" /> : <Text style={st.joinText}>Join</Text>}
          </Pressable>
        </View>
        {!!error && <Text style={st.error}>{error}</Text>}

        <View style={{ height: space.xxl }} />
        <XPRules />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Lobby ─────────────────────────────────────────────────────────────────────

function Lobby({ userId, sid, code, pendingJoin }: { userId: string; sid: string; code: string; pendingJoin?: string }) {
  const live = useLinkUpLive(sid, userId);
  const { session, members, cards, loading, error } = live;
  const { loadTemplate, startWorkout, confirmStartNew, isActive } = useWorkout();

  const isHost  = session?.host_id === userId;
  const me      = members.find(m => m.user_id === userId);
  const host    = session ? cards.get(session.host_id) : undefined;

  const [plan,     setPlan]     = useState<LinkUpPlan | null>(null);
  const [starting, setStarting] = useState(false);
  const [friends,  setFriends]  = useState<FriendRow[]>([]);
  const [invited,  setInvited]  = useState<Set<string>>(new Set());

  useEffect(() => {
    fetchFriends().then(list => setFriends(list.filter(f => f.status === 'accepted'))).catch(() => {});
  }, []);

  // Session gone (ended / removed) → back to the start screen
  useEffect(() => {
    if (!loading && (error || session?.status === 'ended' || (session && !me))) setActiveLinkUp(null);
  }, [loading, error, session, me]);

  // Host pressed start → everyone drops into the workout, once
  const launched = useRef(false);
  useEffect(() => {
    if (session?.status !== 'active' || launched.current || me?.finished_at) return;
    launched.current = true;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const go = () => {
      if (session.plan?.exercises?.length) loadTemplate(session.plan.exercises, session.plan.name, null);
      else startWorkout();
      router.replace('/workout');
    };
    // Already mid-workout (came back to the lobby)? Stay here; the footer offers "Back to Workout".
    if (!isActive) confirmStartNew(go);
  }, [session?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const share = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void Share.share({ message: `${LINKUP_NAME} with me on Redy 💪 Code: ${code}\n${linkUpInviteLink(code)}` });
  };

  const start = async () => {
    if (!session) return;
    setStarting(true);
    try { await startLinkUp(sid, plan); }
    catch { Alert.alert('Couldn’t start', 'Check your connection and try again.'); setStarting(false); }
  };

  const leave = () => {
    Alert.alert(`Leave this ${LINKUP_NAME}?`, isHost && members.length > 1 ? 'Your partners can keep going without you.' : undefined, [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => { void leaveLinkUp(sid, userId); } },
    ]);
  };

  const switchTo = (newCode: string) => {
    Alert.alert(`Join ${newCode}?`, `You'll leave your current ${LINKUP_NAME} (${code}).`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Switch', onPress: async () => {
          await leaveLinkUp(sid, userId);
          joinLinkUp(newCode).catch(() => Alert.alert('Couldn’t join', 'That code may have expired.'));
        },
      },
    ]);
  };

  const invitable = useMemo(
    () => friends.filter(f => !members.some(m => m.user_id === f.id)),
    [friends, members],
  );

  if (loading && !session) return <ActivityIndicator color={LINKUP_COLOR} style={{ marginTop: 80 }} />;

  const inProgress = session?.status === 'active';

  return (
    <>
      <ScrollView contentContainerStyle={[st.content, { paddingBottom: 160 }]} showsVerticalScrollIndicator={false}>
        {!!pendingJoin && pendingJoin !== code && (
          <Pressable style={st.switchBanner} onPress={() => switchTo(pendingJoin)}>
            <Ionicons name="swap-horizontal" size={16} color={LINKUP_COLOR} />
            <Text style={st.switchText}>Switch to session {pendingJoin}</Text>
          </Pressable>
        )}

        {/* Code */}
        <View style={[st.card, st.codeCard]}>
          <LinearGradient colors={['rgba(255,79,139,0.16)', 'rgba(177,79,255,0.06)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill} pointerEvents="none" />
          <Text style={type.label}>SESSION CODE</Text>
          <Text style={st.bigCode} accessibilityLabel={`Code ${code.split('').join(' ')}`}>
            {code.slice(0, 3)} {code.slice(3)}
          </Text>
          <Pressable style={({ pressed }) => [st.shareBtn, pressed && { opacity: 0.75 }]} onPress={share}>
            <Ionicons name="share-outline" size={16} color="#fff" />
            <Text style={st.shareText}>Share invite</Text>
          </Pressable>
        </View>

        {/* Who's here */}
        <Text style={st.sectionLabel}>IN THIS SESSION · {members.length}/{LINKUP_MAX_PEOPLE}</Text>
        {members.map(m => {
          const c = cards.get(m.user_id);
          const name = m.user_id === userId ? 'You' : c?.display_name ?? '…';
          return (
            <Animated.View key={m.user_id} entering={FadeIn} style={st.memberRow}>
              <PlayerAvatar id={m.user_id} name={c?.display_name ?? name} size={40} badge={m.user_id === session?.host_id ? 'host' : undefined} />
              <View style={{ flex: 1 }}>
                <Text style={type.bodyStrong}>{name}</Text>
                <Text style={type.secondary}>
                  {m.user_id === session?.host_id ? 'Host' : c?.handle ? `@${c.handle}` : 'Ready'}
                  {inProgress ? ` · ${m.sets_done} sets` : ''}
                </Text>
              </View>
              <Ionicons name="checkmark-circle" size={20} color={color.green} />
            </Animated.View>
          );
        })}
        {members.length < 2 && <WaitingRow />}

        {/* Plan */}
        {!inProgress && (
          <>
            <Text style={st.sectionLabel}>WORKOUT</Text>
            {isHost ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                <PlanChip label="Freestyle" active={!plan} color={LINKUP_COLOR} onPress={() => setPlan(null)} />
                {PLANS.map(p => (
                  <PlanChip key={p.id} label={p.name} active={plan?.name === p.name} color={p.color}
                    onPress={() => setPlan({ name: p.name, exercises: p.exercises })} />
                ))}
              </ScrollView>
            ) : (
              <Text style={type.body}>{session?.plan?.name ?? 'Freestyle'} · {host?.display_name ?? 'The host'} picks</Text>
            )}
            <Text style={[type.secondary, { marginTop: space.sm }]}>
              {plan || session?.plan ? 'Everyone gets the same exercises; log your own weights.' : 'Everyone logs whatever they’re training.'}
            </Text>
          </>
        )}

        {/* Invite friends */}
        {invitable.length > 0 && (
          <>
            <Text style={st.sectionLabel}>INVITE FRIENDS</Text>
            {invitable.map(f => (
              <View key={f.id} style={st.memberRow}>
                <PlayerAvatar id={f.id} name={f.display_name} size={36} />
                <Text style={[type.bodyStrong, { flex: 1 }]}>{f.display_name}</Text>
                {invited.has(f.id) ? <Text style={st.doneText}>Invited ✓</Text> : (
                  <Pressable style={st.smallBtn} onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setInvited(p => new Set(p).add(f.id));
                    inviteFriend(sid, userId, f.id).catch(() => setInvited(p => { const n = new Set(p); n.delete(f.id); return n; }));
                  }}>
                    <Text style={st.smallBtnText}>Invite</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </>
        )}

        <Pressable style={st.leaveBtn} onPress={leave}>
          <Text style={st.leaveText}>Leave {LINKUP_NAME}</Text>
        </Pressable>
      </ScrollView>

      {/* Sticky action */}
      <View style={st.footer}>
        {inProgress ? (
          <Pressable style={st.primaryBtn} onPress={() => router.replace('/workout')}>
            <LinearGradient colors={LINKUP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
            <Text style={st.primaryText}>Back to Workout</Text>
          </Pressable>
        ) : isHost ? (
          <Pressable
            style={[st.primaryBtn, (members.length < 2 || starting) && { opacity: 0.45 }]}
            disabled={members.length < 2 || starting}
            onPress={start}
          >
            <LinearGradient colors={LINKUP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
            {starting ? <ActivityIndicator color="#fff" /> : (
              <Text style={st.primaryText}>{members.length < 2 ? 'Waiting for a partner…' : `Start ${LINKUP_NAME} · ${members.length} people`}</Text>
            )}
          </Pressable>
        ) : (
          <View style={st.waitingFooter}>
            <PulseDot />
            <Text style={type.bodyStrong}>Waiting for {host?.display_name?.split(' ')[0] ?? 'the host'} to start</Text>
          </View>
        )}
      </View>
    </>
  );
}

function PlanChip({ label, active, color: c, onPress }: { label: string; active: boolean; color: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => { Haptics.selectionAsync(); onPress(); }}
      style={[st.chip, active ? { backgroundColor: c + '30', borderColor: c } : null]}
    >
      <Text style={[st.chipText, active && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

function PulseDot() {
  const o = useSharedValue(0.3);
  useEffect(() => { o.value = withRepeat(withTiming(1, { duration: 900 }), -1, true); }, [o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[st.pulse, style]} />;
}

function WaitingRow() {
  return (
    <View style={[st.memberRow, { borderStyle: 'dashed' }]}>
      <View style={st.emptyAvatar}><Ionicons name="person-add-outline" size={18} color="rgba(255,255,255,0.5)" /></View>
      <Text style={[type.secondary, { flex: 1 }]}>Share the code. Partners join from their own phone.</Text>
      <PulseDot />
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const st = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: screen.padX, paddingTop: space.sm, paddingBottom: space.md,
  },
  headerTitle: { ...type.heading, fontSize: 18 },
  headerIcon: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: color.border,
  },
  content: { paddingHorizontal: screen.padX, paddingBottom: 60 },

  hero: { alignItems: 'center', paddingTop: space.lg, paddingBottom: space.xxl },
  heroIcon: { width: 68, height: 68, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: space.lg },
  heroTitle: { ...type.display },
  heroSub: { ...type.body, textAlign: 'center', marginTop: space.sm, paddingHorizontal: space.sm },

  card: { ...card, overflow: 'hidden' },
  sectionLabel: { ...type.label, marginTop: space.xxl, marginBottom: space.sm },

  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  ruleText: { ...type.body, flex: 1 },
  ruleXP: { fontSize: 15, fontWeight: '900', color: color.gold },

  primaryBtn: {
    height: 56, borderRadius: radius.md, overflow: 'hidden',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
  },
  primaryText: { fontSize: 16, fontWeight: '800', color: '#fff' },

  orRow:  { flexDirection: 'row', alignItems: 'center', gap: space.md, marginVertical: space.xl },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.18)' },
  orText: { ...type.secondary },

  joinRow: { flexDirection: 'row', gap: space.sm },
  codeInput: {
    flex: 1, height: 56, borderRadius: radius.md, textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: color.border,
    fontSize: 26, fontWeight: '800', letterSpacing: 8, color: '#fff', fontVariant: ['tabular-nums'],
  },
  joinBtn: {
    width: 88, height: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: color.border,
  },
  joinBtnReady: { backgroundColor: LINKUP_COLOR, borderColor: LINKUP_COLOR },
  joinText: { fontSize: 16, fontWeight: '800', color: '#fff' },
  error: { fontSize: 13, color: color.red, marginTop: space.sm, lineHeight: 18 },

  inviteRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    ...card, padding: space.md, marginBottom: space.lg, borderColor: LINKUP_COLOR + '55',
  },

  codeCard: { alignItems: 'center', paddingVertical: space.xxl, borderColor: LINKUP_COLOR + '45' },
  bigCode: {
    fontSize: 52, fontWeight: '900', color: '#fff', letterSpacing: 6,
    marginTop: space.sm, marginBottom: space.lg, fontVariant: ['tabular-nums'],
  },
  shareBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: space.lg, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: LINKUP_COLOR,
  },
  shareText: { fontSize: 14, fontWeight: '800', color: '#fff' },

  memberRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    backgroundColor: color.card, borderRadius: radius.md, borderWidth: 1, borderColor: color.border,
    padding: space.md, marginBottom: space.sm,
  },
  emptyAvatar: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.3)',
  },
  pulse: { width: 9, height: 9, borderRadius: 5, backgroundColor: LINKUP_COLOR },

  chip: {
    paddingHorizontal: space.lg, height: 38, borderRadius: radius.pill, justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)', borderWidth: 1, borderColor: color.border,
  },
  chipText: { fontSize: 14, fontWeight: '700', color: color.textSoft },

  smallBtn: {
    paddingHorizontal: space.lg, height: 34, borderRadius: radius.pill,
    backgroundColor: LINKUP_COLOR, alignItems: 'center', justifyContent: 'center',
  },
  smallBtnText: { fontSize: 13, fontWeight: '800', color: '#fff' },
  doneText: { fontSize: 13, fontWeight: '700', color: color.green },

  switchBanner: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, justifyContent: 'center',
    padding: space.md, borderRadius: radius.md, marginBottom: space.lg,
    backgroundColor: 'rgba(255,79,139,0.12)', borderWidth: 1, borderColor: LINKUP_COLOR + '55',
  },
  switchText: { fontSize: 14, fontWeight: '800', color: LINKUP_COLOR },

  leaveBtn:  { alignSelf: 'center', padding: space.lg, marginTop: space.xl },
  leaveText: { fontSize: 14, fontWeight: '700', color: color.textMuted },

  footer: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingHorizontal: screen.padX, paddingTop: space.md, paddingBottom: 34,
    backgroundColor: 'rgba(10,15,30,0.92)',
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.10)',
  },
  waitingFooter: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md },
});
