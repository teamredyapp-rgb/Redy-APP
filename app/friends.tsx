/**
 * Friends — claim an @username, share your friend code, add people,
 * answer requests, and see who's been training this week.
 * Opens from an invite link too: /friends?invite=CODE
 */

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, Share, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBackground } from '@/components/AppBackground';
import { BackButton } from '@/components/BackButton';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { LINKUP_COLOR, LINKUP_GRADIENT, LINKUP_NAME } from '@/constants/social';
import { card, color, radius, screen, space, type } from '@/constants/theme';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import {
  acceptFriend, fetchFriends, fetchMyIdentity, findPlayer, inviteLink, isMissingMigration,
  lastTrainedLabel, levelOf, removeFriendship, saveHandle, sendFriendRequest, suggestHandle,
  type FriendRow, type MyIdentity, type PlayerCard,
} from '@/lib/social';

export default function FriendsScreen() {
  const { userId, session } = useAuth();
  const { invite } = useLocalSearchParams<{ invite?: string }>();

  const [me,       setMe]       = useState<MyIdentity | null>(null);
  const [friends,  setFriends]  = useState<FriendRow[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [notReady, setNotReady] = useState(false); // migration 003 not run yet

  const load = useCallback(async () => {
    if (!userId) { setLoading(false); return; }
    try {
      const [identity, list] = await Promise.all([fetchMyIdentity(userId), fetchFriends()]);
      setMe(identity);
      setFriends(list);
      setNotReady(false);
    } catch (e) {
      if (isMissingMigration(e)) setNotReady(true);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const incoming = friends.filter(f => f.status === 'pending' && f.incoming);
  const outgoing = friends.filter(f => f.status === 'pending' && !f.incoming);
  const accepted = useMemo(
    () => friends.filter(f => f.status === 'accepted')
      .sort((a, b) => b.workouts_this_week - a.workouts_this_week || b.total_xp - a.total_xp),
    [friends],
  );

  return (
    <View style={st.root}>
      <AppBackground />
      <SafeAreaView style={st.safe}>
        <View style={st.header}>
          <BackButton />
          <Text style={st.headerTitle}>Friends</Text>
          <View style={{ width: 72 }} />
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={st.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {!userId ? (
              <GuestCard />
            ) : loading ? (
              <ActivityIndicator color={LINKUP_COLOR} style={{ marginTop: 60 }} />
            ) : notReady ? (
              <View style={st.card}>
                <Text style={type.heading}>Almost there</Text>
                <Text style={[type.body, { marginTop: 6 }]}>
                  Friends need a quick database update. Run{' '}
                  <Text style={{ fontWeight: '800' }}>lib/migrations/003_friends_and_link_up.sql</Text>{' '}
                  in the Supabase SQL editor, then come back.
                </Text>
              </View>
            ) : !me?.handle ? (
              <ClaimHandle
                userId={userId}
                suggestion={suggestHandle(me?.display_name ?? '', session?.user?.email)}
                onSaved={load}
              />
            ) : (
              <>
                <MyCard me={me} />
                <AddFriend initialQuery={invite} onAdded={load} />

                {incoming.length > 0 && (
                  <>
                    <Text style={st.sectionLabel}>REQUESTS · {incoming.length}</Text>
                    {incoming.map(f => <RequestRow key={f.friendship_id} f={f} onChange={load} />)}
                  </>
                )}

                <Text style={st.sectionLabel}>
                  YOUR CREW{accepted.length ? ` · ${accepted.length}` : ''}
                </Text>
                {accepted.length === 0 ? (
                  <View style={st.empty}>
                    <Ionicons name="people-outline" size={28} color="rgba(255,255,255,0.35)" />
                    <Text style={st.emptyTitle}>No friends yet</Text>
                    <Text style={st.emptyText}>
                      Share your code with your gym partner. Friends can {LINKUP_NAME} with you for bonus XP.
                    </Text>
                  </View>
                ) : (
                  accepted.map(f => <FriendRowView key={f.friendship_id} f={f} onChange={load} />)
                )}

                {outgoing.length > 0 && (
                  <>
                    <Text style={st.sectionLabel}>SENT</Text>
                    {outgoing.map(f => <RequestRow key={f.friendship_id} f={f} onChange={load} />)}
                  </>
                )}
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

// ─── Guest ─────────────────────────────────────────────────────────────────────

function GuestCard() {
  return (
    <View style={[st.card, { alignItems: 'center', paddingVertical: space.xxl }]}>
      <Ionicons name="people" size={36} color={LINKUP_COLOR} />
      <Text style={[type.heading, { marginTop: space.md }]}>Train with friends</Text>
      <Text style={[type.body, { textAlign: 'center', marginTop: 6 }]}>
        Add friends, see who&apos;s training, and {LINKUP_NAME} for bonus XP.
      </Text>
      <Pressable style={[st.primaryBtn, { alignSelf: 'stretch', marginTop: space.xl }]} onPress={() => requireAccount(null, 'social')}>
        <LinearGradient colors={LINKUP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        <Text style={st.primaryText}>Create Free Account</Text>
      </Pressable>
    </View>
  );
}

// ─── Claim @handle ─────────────────────────────────────────────────────────────

function ClaimHandle({ userId, suggestion, onSaved }: { userId: string; suggestion: string; onSaved: () => void }) {
  const [value,  setValue]  = useState(suggestion);
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const save = async () => {
    setError('');
    setSaving(true);
    try {
      const res = await saveHandle(userId, value);
      if (res === 'ok') { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); onSaved(); }
      else if (res === 'taken') setError('That one’s taken. Try another.');
      else setError('3–20 characters: letters, numbers, _ or .');
    } catch {
      setError('Couldn’t save. Check your connection.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={st.card}>
      <Text style={type.label}>STEP 1</Text>
      <Text style={[type.heading, { marginTop: 6 }]}>Pick your @username</Text>
      <Text style={[type.secondary, { marginTop: 4 }]}>This is how friends find you. You can change it later.</Text>
      <View style={[st.inputRow, { marginTop: space.lg }]}>
        <Text style={st.at}>@</Text>
        <TextInput
          style={st.input}
          value={value}
          onChangeText={t => setValue(t.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
          placeholder="username"
          placeholderTextColor="rgba(255,255,255,0.30)"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={20}
          returnKeyType="done"
          onSubmitEditing={save}
          selectionColor={LINKUP_COLOR}
        />
      </View>
      {!!error && <Text style={st.error}>{error}</Text>}
      <Pressable style={[st.primaryBtn, { marginTop: space.lg }, (saving || value.length < 3) && { opacity: 0.5 }]}
        disabled={saving || value.length < 3} onPress={save}>
        <LinearGradient colors={LINKUP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={st.primaryText}>Claim @{value || 'username'}</Text>}
      </Pressable>
    </View>
  );
}

// ─── My card ───────────────────────────────────────────────────────────────────

function MyCard({ me }: { me: MyIdentity }) {
  const share = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const code = me.friend_code ?? '';
    void Share.share({
      message: `Add me on Redy 💪 @${me.handle}${code ? `\nFriend code: ${code}\n${inviteLink(code)}` : ''}`,
    });
  };
  return (
    <View style={[st.card, { borderColor: LINKUP_COLOR + '40' }]}>
      <LinearGradient colors={['rgba(255,79,139,0.10)', 'rgba(0,0,0,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: radius.lg }]} pointerEvents="none" />
      <View style={st.myRow}>
        <View style={{ flex: 1 }}>
          <Text style={type.heading}>@{me.handle}</Text>
          <Text style={[type.secondary, { marginTop: 2 }]}>Friend code</Text>
          <Text style={st.code}>{me.friend_code ?? '--------'}</Text>
        </View>
        <Pressable style={({ pressed }) => [st.shareBtn, pressed && { opacity: 0.7 }]} onPress={share}>
          <Ionicons name="share-outline" size={18} color="#fff" />
          <Text style={st.shareText}>Invite</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ─── Add friend ────────────────────────────────────────────────────────────────

function AddFriend({ initialQuery, onAdded }: { initialQuery?: string; onAdded: () => void }) {
  const [query,   setQuery]   = useState(initialQuery ?? '');
  const [result,  setResult]  = useState<PlayerCard | null>(null);
  const [status,  setStatus]  = useState<'' | 'searching' | 'none' | 'sending' | 'sent' | 'friends'>('');

  const search = useCallback(async (q: string) => {
    if (q.trim().length < 3) return;
    setStatus('searching'); setResult(null);
    try {
      const found = await findPlayer(q);
      setResult(found);
      setStatus(found ? '' : 'none');
    } catch {
      setStatus('none');
    }
  }, []);

  // Opened from an invite link → look the code up straight away
  useEffect(() => { if (initialQuery) void search(initialQuery); }, [initialQuery, search]);

  const add = async () => {
    if (!result) return;
    setStatus('sending');
    try {
      const res = await sendFriendRequest(result.id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setStatus(res === 'accepted' || res === 'already_friends' ? 'friends' : 'sent');
      onAdded();
    } catch {
      setStatus('');
      Alert.alert('Couldn’t add friend', 'Check your connection and try again.');
    }
  };

  return (
    <View style={{ marginTop: space.lg }}>
      <View style={st.inputRow}>
        <Ionicons name="search" size={17} color="rgba(255,255,255,0.45)" />
        <TextInput
          style={st.input}
          value={query}
          onChangeText={t => { setQuery(t); if (status === 'none') setStatus(''); }}
          placeholder="@username or friend code"
          placeholderTextColor="rgba(255,255,255,0.35)"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => search(query)}
          selectionColor={LINKUP_COLOR}
        />
        {status === 'searching'
          ? <ActivityIndicator size="small" color={LINKUP_COLOR} />
          : query.trim().length >= 3 && (
            <Pressable hitSlop={8} onPress={() => search(query)}>
              <Text style={st.findText}>Find</Text>
            </Pressable>
          )}
      </View>

      {status === 'none' && <Text style={st.hint}>No one with that @username or code.</Text>}

      {result && (
        <View style={[st.row, { marginTop: space.sm }]}>
          <PlayerAvatar id={result.id} name={result.display_name} size={42} />
          <View style={st.rowText}>
            <Text style={type.bodyStrong}>{result.display_name}</Text>
            <Text style={type.secondary}>@{result.handle} · Lv {levelOf(result.total_xp)}</Text>
          </View>
          {status === 'sent' ? <Text style={st.doneText}>Requested</Text>
            : status === 'friends' ? <Text style={st.doneText}>Friends ✓</Text>
            : (
              <Pressable style={({ pressed }) => [st.smallBtn, pressed && { opacity: 0.75 }]} onPress={add} disabled={status === 'sending'}>
                {status === 'sending' ? <ActivityIndicator size="small" color="#fff" /> : <Text style={st.smallBtnText}>Add</Text>}
              </Pressable>
            )}
        </View>
      )}
    </View>
  );
}

// ─── Rows ──────────────────────────────────────────────────────────────────────

function RequestRow({ f, onChange }: { f: FriendRow; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onChange(); } finally { setBusy(false); }
  };
  return (
    <View style={st.row}>
      <PlayerAvatar id={f.id} name={f.display_name} size={42} />
      <View style={st.rowText}>
        <Text style={type.bodyStrong}>{f.display_name}</Text>
        <Text style={type.secondary}>@{f.handle} · Lv {levelOf(f.total_xp)}</Text>
      </View>
      {busy ? <ActivityIndicator color={LINKUP_COLOR} /> : f.incoming ? (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Pressable style={st.iconBtn} onPress={() => act(() => removeFriendship(f.friendship_id))} accessibilityLabel="Decline">
            <Ionicons name="close" size={18} color="rgba(255,255,255,0.7)" />
          </Pressable>
          <Pressable style={st.smallBtn} onPress={() => act(() => acceptFriend(f.friendship_id))}>
            <Text style={st.smallBtnText}>Accept</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable hitSlop={8} onPress={() => act(() => removeFriendship(f.friendship_id))}>
          <Text style={st.cancelText}>Cancel</Text>
        </Pressable>
      )}
    </View>
  );
}

function FriendRowView({ f, onChange }: { f: FriendRow; onChange: () => void }) {
  const menu = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert(f.display_name, `@${f.handle}`, [
      { text: `${LINKUP_NAME} now`, onPress: () => router.push('/partner') },
      {
        text: 'Remove friend', style: 'destructive',
        onPress: () => removeFriendship(f.friendship_id).then(onChange).catch(() => {}),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const active = f.workouts_this_week > 0;
  return (
    <Pressable style={({ pressed }) => [st.row, pressed && { opacity: 0.8 }]} onPress={menu}>
      <PlayerAvatar id={f.id} name={f.display_name} size={42} />
      <View style={st.rowText}>
        <Text style={type.bodyStrong}>{f.display_name}</Text>
        <Text style={type.secondary}>Lv {levelOf(f.total_xp)} · {lastTrainedLabel(f.last_workout_at)}</Text>
      </View>
      <View style={[st.weekPill, active && st.weekPillOn]}>
        <Text style={[st.weekNum, active && { color: color.green }]}>{f.workouts_this_week}</Text>
        <Text style={st.weekLabel}>this wk</Text>
      </View>
    </Pressable>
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
  content: { paddingHorizontal: screen.padX, paddingBottom: 60 },

  card: { ...card, overflow: 'hidden' },
  sectionLabel: { ...type.label, marginTop: space.xxl, marginBottom: space.sm },

  myRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  code:  { fontSize: 22, fontWeight: '900', color: color.text, letterSpacing: 3, marginTop: 2, fontVariant: ['tabular-nums'] },
  shareBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: space.lg, paddingVertical: 10, borderRadius: radius.pill,
    backgroundColor: LINKUP_COLOR,
  },
  shareText: { fontSize: 14, fontWeight: '800', color: '#fff' },

  inputRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: radius.md,
    borderWidth: 1, borderColor: color.border,
    paddingHorizontal: space.md, height: 50,
  },
  at:    { fontSize: 17, fontWeight: '800', color: LINKUP_COLOR },
  input: { flex: 1, fontSize: 16, color: color.text, padding: 0 },
  findText: { fontSize: 14, fontWeight: '800', color: LINKUP_COLOR },
  hint:  { ...type.secondary, marginTop: space.sm, marginLeft: space.xs },
  error: { fontSize: 13, color: color.red, marginTop: space.sm },

  primaryBtn: { height: 52, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 16, fontWeight: '800', color: '#fff' },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    backgroundColor: color.card, borderRadius: radius.md,
    borderWidth: 1, borderColor: color.border,
    padding: space.md, marginBottom: space.sm,
  },
  rowText: { flex: 1, gap: 2 },
  smallBtn: {
    paddingHorizontal: space.lg, height: 34, borderRadius: radius.pill,
    backgroundColor: LINKUP_COLOR, alignItems: 'center', justifyContent: 'center', minWidth: 64,
  },
  smallBtnText: { fontSize: 13, fontWeight: '800', color: '#fff' },
  iconBtn: {
    width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  doneText:   { fontSize: 13, fontWeight: '700', color: color.green },
  cancelText: { fontSize: 13, fontWeight: '700', color: color.textMuted },

  weekPill:   { alignItems: 'center', minWidth: 48, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: 'rgba(255,255,255,0.05)' },
  weekPillOn: { backgroundColor: 'rgba(62,207,142,0.12)' },
  weekNum:    { fontSize: 17, fontWeight: '900', color: color.textMuted },
  weekLabel:  { fontSize: 10, fontWeight: '700', color: color.textMuted },

  empty:      { alignItems: 'center', paddingVertical: space.xxl, paddingHorizontal: space.xl, gap: 6 },
  emptyTitle: { ...type.bodyStrong, marginTop: space.xs },
  emptyText:  { ...type.secondary, textAlign: 'center' },
});
