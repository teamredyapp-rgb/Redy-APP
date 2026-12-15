/**
 * The parts of the Friends screen: claiming an @username, your card with the
 * friend code, the add-a-friend search and the actions sheet for one friend.
 */

import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Share, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button, ListRow, Panel, PressableScale, SectionLabel, Txt, type IconName } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { LINKUP_NAME } from '@/constants/social';
import {
  findPlayer, inviteLink, lastTrainedLabel, levelOf, saveHandle, sendFriendRequest,
  type FriendRow, type MyIdentity, type PlayerCard,
} from '@/lib/social';
import { haptic, makeStyles, minHit, radius, space, type, useTheme } from '@/theme';
import { PersonRow, rowEnter, rowExit, rowLayout } from './shared';

/** Opens the system share sheet with your @username, friend code and invite link. */
export function shareMyCode(me: MyIdentity) {
  const code = me.friend_code ?? '';
  void Share.share({
    message: `Add me on Redy: @${me.handle}${code ? `\nFriend code: ${code}\n${inviteLink(code)}` : ''}`,
  });
}

// ─── Claim @username ───────────────────────────────────────────────────────────

export function ClaimHandle({ userId, suggestion, onSaved }: {
  userId: string; suggestion: string; onSaved: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const [value, setValue] = useState(suggestion);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);

  const save = async () => {
    if (saving || value.length < 3) return;
    setError('');
    setSaving(true);
    try {
      const res = await saveHandle(userId, value);
      if (res === 'ok') { haptic('success'); onSaved(); }
      else if (res === 'taken') setError('That one is taken. Try another.');
      else setError('Use 3 to 20 characters: letters, numbers, _ or .');
    } catch {
      setError('Couldn’t save. Check your connection, then try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel style={s.gapMd}>
      <View style={s.gapXs}>
        <Txt variant="heading" accessibilityRole="header">Pick your @username</Txt>
        <Txt variant="sub" tone="muted">This is how friends find you.</Txt>
      </View>
      <View style={[s.field, { borderColor: error ? c.danger : focused ? c.accentFg : c.border }]}>
        <Txt variant="bodyStrong" tone="accent">@</Txt>
        <TextInput
          style={s.input}
          value={value}
          onChangeText={t => { setValue(t.toLowerCase().replace(/[^a-z0-9_.]/g, '')); setError(''); }}
          placeholder="username"
          placeholderTextColor={c.textMuted}
          selectionColor={c.accentFg}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={20}
          returnKeyType="done"
          onSubmitEditing={save}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel="Username"
        />
      </View>
      {!!error && (
        <Txt variant="caption" tone="danger" accessibilityLiveRegion="polite">{error}</Txt>
      )}
      <Button
        label={`Claim @${value || 'username'}`}
        onPress={save}
        loading={saving}
        disabled={value.length < 3}
        haptic="medium"
      />
    </Panel>
  );
}

// ─── Your card ─────────────────────────────────────────────────────────────────

export function MyCard({ me }: { me: MyIdentity }) {
  const s = useStyles();
  const code = me.friend_code;
  return (
    <Panel style={s.myCard}>
      <View style={s.flex}>
        <Txt variant="heading" numberOfLines={1}>@{me.handle}</Txt>
        <SectionLabel style={s.codeLabel}>Friend code</SectionLabel>
        <Txt
          variant="numLg"
          accessibilityLabel={code ? `Friend code ${code.split('').join(' ')}` : 'No friend code yet'}
        >
          {code ?? '—'}
        </Txt>
      </View>
      <Button
        label="Invite"
        icon="share-outline"
        variant="secondary"
        size="md"
        onPress={() => shareMyCode(me)}
        accessibilityLabel="Invite a friend: share your code"
      />
    </Panel>
  );
}

// ─── Add a friend ──────────────────────────────────────────────────────────────

/** @usernames and friend codes are at least 3 characters. */
const searchable = (q?: string) => (q ?? '').trim().length >= 3;

type AddStatus = '' | 'searching' | 'none' | 'error' | 'self' | 'sending' | 'sent' | 'friends' | 'sendError';

export function AddFriend({ myId, initialQuery, onAdded, onShareCode }: {
  myId: string;
  initialQuery?: string;
  onAdded: () => void;
  onShareCode: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const [query, setQuery] = useState(initialQuery ?? '');
  const [result, setResult] = useState<PlayerCard | null>(null);
  const [status, setStatus] = useState<AddStatus>(searchable(initialQuery) ? 'searching' : '');
  const [focused, setFocused] = useState(false);

  const settle = useCallback((found: PlayerCard | null) => {
    setResult(found && found.id !== myId ? found : null);
    setStatus(!found ? 'none' : found.id === myId ? 'self' : '');
  }, [myId]);

  const search = (q: string) => {
    if (!searchable(q)) return;
    setStatus('searching');
    setResult(null);
    findPlayer(q).then(settle).catch(() => setStatus('error'));
  };

  // A new invite link while this screen is open fills in its code
  const [seenInvite, setSeenInvite] = useState(initialQuery);
  if (initialQuery !== seenInvite) {
    setSeenInvite(initialQuery);
    if (initialQuery) setQuery(initialQuery);
    setResult(null);
    setStatus(searchable(initialQuery) ? 'searching' : '');
  }

  // Opened from an invite link: look the code up straight away
  useEffect(() => {
    if (!initialQuery || !searchable(initialQuery)) return;
    findPlayer(initialQuery).then(settle).catch(() => setStatus('error'));
  }, [initialQuery, settle]);

  const add = async () => {
    if (!result) return;
    setStatus('sending');
    try {
      const res = await sendFriendRequest(result.id);
      haptic('success');
      setStatus(res === 'accepted' || res === 'already_friends' ? 'friends' : 'sent');
      onAdded();
    } catch {
      setStatus('sendError');
    }
  };

  const canFind = searchable(query);
  const message =
    status === 'none' ? 'No one has that @username or friend code. Check the spelling, or ask them for their code.'
    : status === 'error' ? 'Couldn’t search. Check your connection, then try again.'
    : status === 'self' ? 'That’s you. Enter a friend’s @username or code.'
    : '';

  return (
    <View style={s.gapSm}>
      <SectionLabel>Add a friend</SectionLabel>
      <View style={[s.field, { borderColor: focused ? c.accentFg : c.border }]}>
        <Ionicons name="search-outline" size={20} color={c.textMuted} />
        <TextInput
          style={s.input}
          value={query}
          onChangeText={t => { setQuery(t); if (status === 'none' || status === 'error' || status === 'self') setStatus(''); }}
          placeholder="@username or friend code"
          placeholderTextColor={c.textMuted}
          selectionColor={c.accentFg}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => search(query)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel="Username or friend code"
        />
        {status === 'searching' ? (
          <View style={s.findBtn} accessibilityLabel="Searching" accessibilityRole="progressbar">
            <ActivityIndicator color={c.accentFg} />
          </View>
        ) : canFind && (
          <PressableScale onPress={() => search(query)} haptic="select" accessibilityLabel="Find" style={s.findBtn}>
            <Txt variant="subStrong" tone="accent">Find</Txt>
          </PressableScale>
        )}
      </View>

      {!!message && (
        <Animated.View entering={rowEnter} exiting={rowExit} style={s.gapXs}>
          <Txt variant="sub" tone={status === 'error' ? 'danger' : 'muted'} accessibilityLiveRegion="polite">{message}</Txt>
          {status === 'none' && (
            <PressableScale onPress={onShareCode} haptic="select" style={s.textBtn} accessibilityLabel="Share your code instead">
              <Txt variant="subStrong" tone="accent">Share your code instead</Txt>
            </PressableScale>
          )}
        </Animated.View>
      )}

      {result && (
        <Animated.View entering={rowEnter} exiting={rowExit} layout={rowLayout}>
          <Panel style={s.resultPanel}>
            <PersonRow
              id={result.id}
              name={result.display_name}
              title={result.display_name}
              sub={`@${result.handle} · Level ${levelOf(result.total_xp)}`}
              divider={false}
              trailing={
                status === 'sent' ? <StatusTag icon="time-outline" label="Requested" />
                : status === 'friends' ? <StatusTag icon="checkmark-circle-outline" label="Friends" />
                : (
                  <Button
                    label="Add"
                    icon="person-add-outline"
                    size="md"
                    onPress={add}
                    loading={status === 'sending'}
                    haptic="medium"
                    accessibilityLabel={`Add ${result.display_name} as a friend`}
                  />
                )
              }
            />
            {status === 'sendError' && (
              <Txt variant="caption" tone="danger" accessibilityLiveRegion="polite" style={s.sendError}>
                Couldn’t send the request. Check your connection, then try again.
              </Txt>
            )}
          </Panel>
        </Animated.View>
      )}
    </View>
  );
}

/** A quiet state label with an icon, in place of a button that has done its job. */
export function StatusTag({ icon, label }: { icon: IconName; label: string }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.tag} accessible accessibilityLabel={label}>
      <Ionicons name={icon} size={20} color={c.accentFg} />
      <Txt variant="subStrong" tone="muted">{label}</Txt>
    </View>
  );
}

// ─── One friend's actions ──────────────────────────────────────────────────────

export function FriendSheet({ friend, visible, onClose, onLinkUp, onRemove, onReport, onBlock }: {
  friend: FriendRow | null;
  visible: boolean;
  onClose: () => void;
  onLinkUp: () => void;
  onRemove: (f: FriendRow) => void;
  onReport: (f: FriendRow) => void;
  onBlock: (f: FriendRow) => void;
}) {
  const s = useStyles();
  if (!friend) return null;
  return (
    <Sheet visible={visible} onClose={onClose} title={friend.display_name}>
      <Txt variant="sub" tone="muted" style={s.sheetSub}>
        @{friend.handle} · Level {levelOf(friend.total_xp)} · {lastTrainedLabel(friend.last_workout_at)}
      </Txt>
      <ListRow
        icon="people-outline"
        title={`${LINKUP_NAME} now`}
        sub="Start a live session and invite them from the lobby"
        onPress={onLinkUp}
      />
      <ListRow
        icon="person-remove-outline"
        title="Remove friend"
        tone="danger"
        onPress={() => onRemove(friend)}
        accessibilityLabel={`Remove ${friend.display_name} from your friends`}
      />
      <ListRow
        icon="flag-outline"
        title="Report"
        sub="Tell us about abuse or a fake account"
        tone="danger"
        onPress={() => onReport(friend)}
        accessibilityLabel={`Report ${friend.display_name}`}
      />
      <ListRow
        icon="ban-outline"
        title="Block"
        sub="Removes them and stops new requests"
        tone="danger"
        divider={false}
        onPress={() => onBlock(friend)}
        accessibilityLabel={`Block ${friend.display_name}`}
      />
    </Sheet>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  gapXs: { gap: space.xs },
  gapSm: { gap: space.sm },
  gapMd: { gap: space.md },
  field: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    minHeight: 52, paddingLeft: space.lg, paddingRight: space.xs,
    borderRadius: radius.md, borderWidth: 1, backgroundColor: c.panelHi,
  },
  input: { ...type.body, flex: 1, minHeight: 50, color: c.text, paddingVertical: 0 },
  findBtn: { minHeight: minHit, minWidth: minHit + space.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
  textBtn: { minHeight: minHit, justifyContent: 'center', alignSelf: 'flex-start' },
  myCard: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  codeLabel: { marginTop: space.sm },
  resultPanel: { paddingVertical: 0 },
  sendError: { paddingBottom: space.md },
  tag: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: minHit },
  sheetSub: { marginBottom: space.sm },
}));
