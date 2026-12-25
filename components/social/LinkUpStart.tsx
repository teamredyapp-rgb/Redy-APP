/**
 * Link Up before a session: what it is, invites from friends, a 6-digit code to
 * join with, and "Start a Link Up" at the bottom.
 */

import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { DONE_BAR_ID, KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { Button, IconButton, Txt } from '@/components/ui';
import { Big, PageName, Row, SectionTitle } from '@/components/ui/figures';
import { Sheet } from '@/components/ui/Sheet';
import { StagePage, useTyping } from '@/components/ui/StagePage';
import { useUndoToast } from '@/components/ui/UndoToast';
import { LINKUP_MAX_PEOPLE, LINKUP_NAME, LINKUP_XP, LINKUP_XP_RULES } from '@/constants/social';
import { requireAccount } from '@/lib/accountGate';
import {
  createLinkUp, dismissInvite, fetchMyInvites, joinLinkUp, type LinkUpInvite,
} from '@/lib/linkUp';
import { isMissingMigration, type PlayerCard } from '@/lib/social';
import { bigType, font, makeStyles, radius, useTheme } from '@/theme';
import { Rings } from './Rings';
import { firstName, PersonRow, rowEnter, rowExit, rowLayout } from './shared';

type Invite = LinkUpInvite & { from: PlayerCard | null };
type ErrorAt = 'invite' | 'code' | 'create';

const cleanCode = (raw?: string) => (raw ?? '').replace(/\D/g, '').slice(0, 6);
/** The code box and the button next to it. */
const JOIN_H = 60;

// ─── What it is ────────────────────────────────────────────────────────────────

const ART = { drawing: <Rings top={55} r={92} thick={28} />, end: 298 };

function Pitch({ onBonus }: { onBonus: () => void }) {
  const { c } = useTheme();
  return (
    <>
      <PageName size={62} line={0.86}>Train together, each on your own phone</PageName>
      <Txt tone="soft" style={{ fontSize: 16, lineHeight: 22, marginTop: 10, marginBottom: 16 }}>
        See each other&apos;s sets and records live. Finish together for{' '}
        <Text accessibilityRole="link" accessibilityHint="Shows every bonus" onPress={onBonus} style={{ fontFamily: font.bold, color: c.violet }}>
          {LINKUP_XP.together} bonus XP
        </Text>.
      </Txt>
    </>
  );
}

function BonusSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title="Bonus XP" sub="Once a day, on top of what the workout gives you.">
      {LINKUP_XP_RULES.map((r, i) => (
        <Row key={r.label} first={i === 0} title={r.label} right={<Big size={26} color={c.violet}>{r.xp}</Big>} accessibilityLabel={`${r.label}: ${r.xp} XP`} />
      ))}
    </Sheet>
  );
}

export function GuestLinkUp({ friends }: { friends: ReactNode }) {
  const [rulesOpen, setRulesOpen] = useState(false);
  return (
    <>
      <StagePage title={LINKUP_NAME} right={friends} art={ART} footer={<Button label="Make an account" onPress={() => requireAccount(null, 'social')} />}>
        <Pitch onBonus={() => setRulesOpen(true)} />
      </StagePage>
      <BonusSheet visible={rulesOpen} onClose={() => setRulesOpen(false)} />
    </>
  );
}

// ─── Start or join ─────────────────────────────────────────────────────────────

export function LinkUpStart({ userId, initialCode, friends }: { userId: string; initialCode?: string; friends: ReactNode }) {
  const { c } = useTheme();
  const s = useStyles();
  const showUndo = useUndoToast();

  const [code, setCode] = useState(cleanCode(initialCode));
  const [creating, setCreating] = useState(false);
  const [joiningCode, setJoiningCode] = useState<string | null>(null);
  const [error, setError] = useState<{ at: ErrorAt; text: string } | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [hiddenInvites, setHiddenInvites] = useState<Set<string>>(new Set());
  const [codeFocused, setCodeFocused] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  // A new invite link while this screen is open fills in its code
  const [seenCode, setSeenCode] = useState(initialCode);
  if (initialCode !== seenCode) {
    setSeenCode(initialCode);
    if (initialCode) setCode(cleanCode(initialCode));
  }

  useFocusEffect(useCallback(() => {
    fetchMyInvites(userId).then(setInvites).catch(() => {});
  }, [userId]));

  const explain = (e: unknown, at: ErrorAt) => {
    const msg = (e as Error)?.message;
    const text =
      msg === 'not_found' ? 'No live session with that code. Check the 6 digits with your partner.'
      : msg === 'full' ? `That session is full (${LINKUP_MAX_PEOPLE} people at most).`
      : isMissingMigration(e) ? `${LINKUP_NAME} isn’t available yet. Check back soon.`
      : 'Something went wrong. Check your connection, then try again.';
    setError({ at, text });
  };

  const create = async () => {
    setError(null);
    setCreating(true);
    // On success the active session changes and the lobby replaces this screen
    try { await createLinkUp(null); } catch (e) { explain(e, 'create'); } finally { setCreating(false); }
  };

  const joinWith = async (c6: string, at: ErrorAt) => {
    if (c6.length !== 6) { setError({ at, text: 'Enter the 6-digit code.' }); return; }
    setError(null);
    setJoiningCode(c6);
    try { await joinLinkUp(c6); } catch (e) { explain(e, at); } finally { setJoiningCode(null); }
  };

  const dismiss = (inv: Invite) => {
    const unhide = () => setHiddenInvites(h => { const n = new Set(h); n.delete(inv.id); return n; });
    setHiddenInvites(h => new Set(h).add(inv.id));
    showUndo({
      message: `Invite from ${inv.from?.display_name ?? 'a friend'} dismissed`,
      onUndo: unhide,
      onCommit: async () => {
        await dismissInvite(inv.id);
        setInvites(list => list.filter(i => i.id !== inv.id));
        unhide();
      },
    });
  };

  const busy = creating || joiningCode !== null;
  const shown = invites.filter(i => !hiddenInvites.has(i.id));

  const typed = code.length === 6;
  // Start steps aside for the keyboard. Not for the field: leaving it would move Join from under the tap.
  const typing = useTyping();
  const footer = !typing && (
    <>
      {error?.at === 'create' && <ErrorText text={error.text} />}
      <Button
        label={`Start a ${LINKUP_NAME}`}
        icon="add"
        onPress={() => { void create(); }}
        loading={creating}
        disabled={busy && !creating}
        haptic="medium"
      />
    </>
  );

  return (
    <>
      <StagePage title={LINKUP_NAME} right={friends} art={ART} footer={footer}>
        <KeyboardDoneBar />
        <Pitch onBonus={() => setRulesOpen(true)} />

        {shown.length > 0 && (
          <Animated.View layout={rowLayout} style={{ marginBottom: 12 }}>
            <SectionTitle first>Invites</SectionTitle>
            {shown.map((inv, i) => {
              const name = firstName(inv.from?.display_name) ?? 'A friend';
              return (
                <Animated.View key={inv.id} entering={rowEnter} exiting={rowExit} layout={rowLayout}>
                  <PersonRow
                    first={i === 0}
                    id={inv.from_id}
                    name={inv.from?.display_name ?? '?'}
                    title={`${name} is waiting`}
                    sub={`Code ${inv.code.slice(0, 3)} ${inv.code.slice(3)}`}
                    right={
                      <View style={s.actions}>
                        <IconButton icon="close" label={`Dismiss invite from ${name}`} onPress={() => dismiss(inv)} />
                        <Button
                          label="Join"
                          variant="people"
                          size="md"
                          loading={joiningCode === inv.code}
                          disabled={busy && joiningCode !== inv.code}
                          onPress={() => { void joinWith(inv.code, 'invite'); }}
                          accessibilityLabel={`Join ${name}’s ${LINKUP_NAME}`}
                        />
                      </View>
                    }
                  />
                </Animated.View>
              );
            })}
            {error?.at === 'invite' && <ErrorText text={error.text} />}
          </Animated.View>
        )}

        <Animated.View layout={rowLayout}>
          <Txt variant="subStrong" style={{ marginBottom: 7 }}>Got a code?</Txt>
          <View style={s.joinRow}>
            <TextInput
              style={[s.code, { borderColor: error?.at === 'code' ? c.danger : codeFocused ? c.text : c.panelHiBorder }]}
              value={code}
              onChangeText={t => { setCode(cleanCode(t)); setError(null); }}
              placeholder="000000"
              placeholderTextColor={c.placeholder}
              selectionColor={c.accentFg}
              keyboardType="number-pad"
              inputAccessoryViewID={DONE_BAR_ID}
              maxLength={6}
              maxFontSizeMultiplier={1.1}
              returnKeyType="go"
              onSubmitEditing={() => { void joinWith(code, 'code'); }}
              onFocus={() => setCodeFocused(true)}
              onBlur={() => setCodeFocused(false)}
              textContentType="oneTimeCode"
              accessibilityLabel="6-digit session code"
            />
            <Button
              label="Join"
              variant={typed ? 'people' : 'secondary'}
              onPress={() => { void joinWith(code, 'code'); }}
              loading={joiningCode !== null && joiningCode === code}
              disabled={busy && joiningCode !== code}
              accessibilityLabel={typed ? `Join session ${code}` : 'Join: enter the 6-digit code first'}
              style={s.join}
            />
          </View>
          {error?.at === 'code' && <ErrorText text={error.text} />}
        </Animated.View>
      </StagePage>
      <BonusSheet visible={rulesOpen} onClose={() => setRulesOpen(false)} />
    </>
  );
}

function ErrorText({ text }: { text: string }) {
  return <Txt variant="sub" tone="danger" accessibilityLiveRegion="polite" style={{ marginVertical: 8 }}>{text}</Txt>;
}

const useStyles = makeStyles(c => ({
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  joinRow: { flexDirection: 'row', gap: 8 },
  code: {
    flex: 1, minWidth: 0, height: JOIN_H, borderRadius: radius.md, borderWidth: 1.5, backgroundColor: c.field, color: c.text,
    textAlign: 'center', paddingVertical: 0, ...bigType(34), marginVertical: 0, letterSpacing: 9,
  },
  join: { minHeight: JOIN_H, borderRadius: radius.md, paddingHorizontal: 24 },
}));
