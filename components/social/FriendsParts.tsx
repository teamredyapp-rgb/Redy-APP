/**
 * The parts of the Friends screen: picking an @username, your card with the
 * friend code, the search, the page before you have friends and the sheet for one friend.
 */

import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Share, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button, Icon, IconButton, Panel, PressableScale, Txt } from '@/components/ui';
import { Big, PageName, Row, RowIcon } from '@/components/ui/figures';
import { CLOSE_MS, Sheet } from '@/components/ui/Sheet';
import { StagePage } from '@/components/ui/StagePage';
import { LINKUP_NAME } from '@/constants/social';
import { requireAccount } from '@/lib/accountGate';
import {
  findPlayer, inviteLink, lastTrainedLabel, levelOf, saveHandle, sendFriendRequest,
  type FriendRow, type MyIdentity, type PlayerCard,
} from '@/lib/social';
import { haptic, layout, makeStyles, minHit, radius, space, type, useTheme } from '@/theme';
import { Rings } from './Rings';
import { PersonRow, rowEnter, rowExit, rowLayout } from './shared';

/** Opens the system share sheet with your @username, friend code and invite link. */
export function shareMyCode(me: MyIdentity) {
  const code = me.friend_code ?? '';
  void Share.share({
    message: `Add me on Redy: @${me.handle}${code ? `\nFriend code: ${code}\n${inviteLink(code)}` : ''}`,
  });
}

/** "E E 8 F" so a screen reader says every letter. */
const spelled = (code: string) => code.split('').join(' ');

// ─── Before you have friends ───────────────────────────────────────────────────

/** Your ring, and one still open for somebody. */
function OpenRings({ title, words, children, footer }: { title: string; words: string; children?: ReactNode; footer: ReactNode }) {
  return (
    <StagePage title="Friends" art={{ drawing: <Rings top={43} r={70} thick={22} open />, end: 220 }} footer={footer}>
      <PageName size={92} line={0.84}>{title}</PageName>
      <Txt tone="soft" style={{ lineHeight: 24, marginTop: 12, marginBottom: 18 }}>{words}</Txt>
      {children}
    </StagePage>
  );
}

export function GuestFriends() {
  return (
    <OpenRings
      title="Bring your gym partner"
      words="Add friends, see who is training, and train together live for bonus XP."
      footer={<Button label="Make an account" onPress={() => requireAccount(null, 'social')} />}
    />
  );
}

/** How long the copy button says it worked. */
const COPIED_MS = 1600;

function CopyButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const copy = async () => {
    await Clipboard.setStringAsync(code);
    haptic('success');
    AccessibilityInfo.announceForAccessibility('Friend code copied');
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };
  return <IconButton icon={copied ? 'checkmark' : 'copy-outline'} label={copied ? 'Copied' : 'Copy your friend code'} onPress={() => { void copy(); }} />;
}

export function NoFriends({ me, search }: { me: MyIdentity; search: ReactNode }) {
  const { c } = useTheme();
  const s = useStyles();
  const code = me.friend_code;
  return (
    <OpenRings
      title="Bring your gym partner"
      words="Send them your code. Once they are in, you can train together live for bonus XP."
      footer={<Button label="Send my code" icon="share-outline" onPress={() => shareMyCode(me)} />}
    >
      {!!code && (
        <View style={s.codeRow}>
          <View accessible accessibilityLabel={`Your friend code ${spelled(code)}`}>
            <Txt variant="numSm" tone="muted">Your friend code</Txt>
            <Big size={40} black color={c.violet} style={{ letterSpacing: 1 }}>{code}</Big>
          </View>
          <CopyButton code={code} />
        </View>
      )}
      {search}
    </OpenRings>
  );
}

// ─── Pick your @username ───────────────────────────────────────────────────────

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
    <OpenRings
      title="Pick your username"
      words="This is how friends find you."
      footer={<Button label="Take this one" onPress={() => { void save(); }} loading={saving} disabled={value.length < 3} haptic="medium" />}
    >
      <View style={[s.field, { borderColor: error ? c.danger : focused ? c.text : c.panelHiBorder }]}>
        <Txt variant="bodyStrong" tone="violet">@</Txt>
        <TextInput
          style={s.input}
          value={value}
          onChangeText={t => { setValue(t.toLowerCase().replace(/[^a-z0-9_.]/g, '')); setError(''); }}
          placeholder="username"
          placeholderTextColor={c.placeholder}
          selectionColor={c.accentFg}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={20}
          returnKeyType="done"
          onSubmitEditing={() => { void save(); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel="Username"
        />
      </View>
      {!!error && <Txt variant="caption" tone="danger" accessibilityLiveRegion="polite" style={{ marginTop: 6 }}>{error}</Txt>}
    </OpenRings>
  );
}

// ─── Your card ─────────────────────────────────────────────────────────────────

export function MyCard({ me }: { me: MyIdentity }) {
  const { c } = useTheme();
  const s = useStyles();
  const code = me.friend_code;
  return (
    <Panel style={s.myCard}>
      <View style={{ flex: 1 }}>
        <Big size={28} black numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>@{me.handle}</Big>
        <Txt variant="numSm" tone="muted" style={{ marginTop: 8, marginBottom: 2 }}>Friend code</Txt>
        <Big size={30} color={c.violet} style={{ letterSpacing: 1 }} accessibilityLabel={code ? `Friend code ${spelled(code)}` : 'No friend code yet'}>
          {code ?? 'None yet'}
        </Big>
      </View>
      <Button
        label="Invite"
        icon="share-outline"
        variant="violet"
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
    <View>
      <View style={[s.field, { borderColor: focused ? c.text : c.panelHiBorder }]}>
        <Icon name="search-outline" size={22} color={c.placeholder} />
        <TextInput
          style={s.input}
          value={query}
          onChangeText={t => { setQuery(t); if (status === 'none' || status === 'error' || status === 'self') setStatus(''); }}
          placeholder="@username or friend code"
          placeholderTextColor={c.placeholder}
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
          <View style={s.find} accessibilityLabel="Searching" accessibilityRole="progressbar">
            <ActivityIndicator color={c.violet} />
          </View>
        ) : canFind && (
          <PressableScale onPress={() => search(query)} haptic="select" accessibilityLabel="Find" style={s.find}>
            <Txt variant="button" tone="violet">Find</Txt>
          </PressableScale>
        )}
      </View>

      {!!message && (
        <Animated.View entering={rowEnter} exiting={rowExit} style={{ marginTop: 10 }}>
          <Txt variant="sub" tone={status === 'error' ? 'danger' : 'soft'} accessibilityLiveRegion="polite">{message}</Txt>
          {status === 'none' && (
            <PressableScale onPress={onShareCode} haptic="select" style={s.textButton} accessibilityLabel="Send them your code instead">
              <Txt variant="subStrong" tone="violet">Send them your code instead</Txt>
            </PressableScale>
          )}
        </Animated.View>
      )}

      {result && (
        <Animated.View entering={rowEnter} exiting={rowExit} layout={rowLayout} style={{ marginTop: 6 }}>
          <PersonRow
            first
            id={result.id}
            name={result.display_name}
            sub={`@${result.handle}, level ${levelOf(result.total_xp)}`}
            right={
              status === 'sent' ? <Txt variant="numSm" tone="muted">Asked</Txt>
              : status === 'friends' ? <Txt variant="numSm" tone="muted">Friends</Txt>
              : (
                <Button
                  label="Add"
                  variant="people"
                  size="md"
                  onPress={() => { void add(); }}
                  loading={status === 'sending'}
                  haptic="medium"
                  accessibilityLabel={`Add ${result.display_name} as a friend`}
                />
              )
            }
          />
          {status === 'sendError' && (
            <Txt variant="sub" tone="danger" accessibilityLiveRegion="polite">
              Couldn’t send the request. Check your connection, then try again.
            </Txt>
          )}
        </Animated.View>
      )}
    </View>
  );
}

// ─── One friend ────────────────────────────────────────────────────────────────

export function FriendSheet({ friend, hasStory, visible, onClose, onRemove, onSafety }: {
  friend: FriendRow | null;
  /** They have a workout up now. */
  hasStory: boolean;
  visible: boolean;
  onClose: () => void;
  onRemove: (f: FriendRow) => void;
  onSafety: (f: FriendRow) => void;
}) {
  const { c } = useTheme();
  if (!friend) return null;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={friend.display_name}
      sub={`@${friend.handle}, level ${levelOf(friend.total_xp)}, ${lastTrainedLabel(friend.last_workout_at)}`}
    >
      {hasStory && (
        <Row
          first chevron minHeight={SHEET_ROW}
          lead={<RowIcon name="play" color={c.violet} />}
          title="See their story"
          titleColor={c.violet}
          sub="The workout they put up"
          onPress={() => {
            onClose();
            // The story opens as a modal, which can't happen while this one is still closing
            setTimeout(() => router.push({ pathname: '/story', params: { who: friend.id } }), CLOSE_MS + 40);
          }}
        />
      )}
      <Row
        first={!hasStory} chevron minHeight={SHEET_ROW}
        lead={<RowIcon name="people-outline" color={c.violet} />}
        title={`${LINKUP_NAME} now`}
        titleColor={c.violet}
        sub="Start a live workout and invite them"
        onPress={() => { onClose(); router.push('/partner'); }}
      />
      <Row
        chevron minHeight={SHEET_ROW}
        lead={<RowIcon name="person-remove-outline" />}
        title="Remove friend"
        titleColor={c.danger}
        sub="They are not told"
        onPress={() => onRemove(friend)}
        accessibilityLabel={`Remove ${friend.display_name} from your friends`}
      />
      <Row
        chevron minHeight={SHEET_ROW}
        lead={<RowIcon name="flag-outline" />}
        title="Report or block"
        titleColor={c.danger}
        sub="Abuse, a fake account, or no more contact"
        onPress={() => onSafety(friend)}
        accessibilityLabel={`Report or block ${friend.display_name}`}
      />
    </Sheet>
  );
}

/** A row in a person's sheet. */
export const SHEET_ROW = 72;

// ─── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(c => ({
  field: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: layout.field, paddingLeft: space.lg, paddingRight: space.xs,
    borderRadius: radius.md, borderWidth: 1.5, backgroundColor: c.field,
  },
  input: { ...type.body, flex: 1, minWidth: 0, minHeight: 50, color: c.text, paddingVertical: 0 },
  find: { minHeight: minHit, minWidth: minHit + space.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
  textButton: { minHeight: minHit, justifyContent: 'center', alignSelf: 'flex-start' },
  myCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: 12 },
  codeRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md,
    borderTopWidth: 1, borderTopColor: c.meterOff, paddingTop: 14, paddingBottom: 18,
  },
}));
