/**
 * Link Up before a session: the pitch, invites from friends, join with a
 * 6-digit code, the bonus XP rules and "Start a Link Up" at the bottom.
 */

import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DONE_BAR_ID, KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { Button, IconButton, Panel, PressableScale, SectionLabel, Txt, type IconName } from '@/components/ui';
import { useUndoToast } from '@/components/ui/UndoToast';
import { LINKUP_MAX_PEOPLE, LINKUP_NAME, LINKUP_TAGLINE, LINKUP_XP_RULES } from '@/constants/social';
import {
  createLinkUp, dismissInvite, fetchMyInvites, joinLinkUp, type LinkUpInvite,
} from '@/lib/linkUp';
import { isMissingMigration, type PlayerCard } from '@/lib/social';
import { layout, makeStyles, radius, space, spring, type, useTheme } from '@/theme';
import { PersonRow, rowEnter, rowExit, rowLayout } from './shared';

type Invite = LinkUpInvite & { from: PlayerCard | null };
type ErrorAt = 'invite' | 'code' | 'create';

const cleanCode = (raw?: string) => (raw ?? '').replace(/\D/g, '').slice(0, 6);

/** The rule icons in lib are filled; the UI uses the outline set. */
const outline = (icon: string) => `${icon}-outline` as IconName;

// ─── Pitch + rules (also shown to guests) ──────────────────────────────────────

export function LinkUpHero() {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.hero}>
      <View style={s.heroIcon}>
        <Ionicons name="people-outline" size={28} color={c.accentFg} />
      </View>
      <Txt variant="title" style={s.center}>{LINKUP_TAGLINE}</Txt>
      <Txt variant="body" tone="muted" style={s.center}>
        See each other’s sets and PRs live, and earn bonus XP for showing up together.
      </Txt>
    </View>
  );
}

function XPRules() {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.section}>
      <SectionLabel>Bonus XP</SectionLabel>
      <Panel style={s.listPanel}>
        {LINKUP_XP_RULES.map((r, i) => (
          <View
            key={r.label}
            style={[s.ruleRow, i < LINKUP_XP_RULES.length - 1 && s.divider]}
            accessible
            accessibilityLabel={`${r.label}: ${r.xp} XP`}
          >
            <Ionicons name={outline(r.icon)} size={22} color={c.accentFg} />
            <Txt variant="body" style={s.flex}>{r.label}</Txt>
            <Txt variant="num" tone="accent">{r.xp}</Txt>
          </View>
        ))}
      </Panel>
    </View>
  );
}

// ─── Start / join ──────────────────────────────────────────────────────────────

export function LinkUpStart({ userId, initialCode }: { userId: string; initialCode?: string }) {
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const showUndo = useUndoToast();

  const [code, setCode] = useState(cleanCode(initialCode));
  const [creating, setCreating] = useState(false);
  const [joiningCode, setJoiningCode] = useState<string | null>(null);
  const [error, setError] = useState<{ at: ErrorAt; text: string } | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [hiddenInvites, setHiddenInvites] = useState<Set<string>>(new Set());
  const [codeFocused, setCodeFocused] = useState(false);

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
  const ready = code.length === 6;
  const shown = invites.filter(i => !hiddenInvites.has(i.id));

  // Join warms up when the code is complete instead of snapping
  const readyProgress = useSharedValue(ready ? 1 : 0);
  useEffect(() => { readyProgress.set(withSpring(ready ? 1 : 0, spring.snappy)); }, [ready, readyProgress]);
  const joinFill = useAnimatedStyle(() => ({
    borderColor: interpolateColor(readyProgress.get(), [0, 1], [c.border, c.accentFg]),
    backgroundColor: interpolateColor(readyProgress.get(), [0, 1], [c.panel, c.panelHi]),
  }));
  const joinText = useAnimatedStyle(() => ({
    color: interpolateColor(readyProgress.get(), [0, 1], [c.textMuted, c.accentFg]),
  }));

  return (
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <KeyboardDoneBar />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <LinkUpHero />

        {shown.length > 0 && (
          <Animated.View layout={rowLayout} style={s.section}>
            <SectionLabel>Invites</SectionLabel>
            <Panel style={s.listPanel}>
              {shown.map((inv, i) => {
                const name = inv.from?.display_name ?? 'A friend';
                return (
                  <Animated.View key={inv.id} entering={rowEnter} exiting={rowExit} layout={rowLayout}>
                    <PersonRow
                      id={inv.from_id}
                      name={inv.from?.display_name ?? '?'}
                      title={`${name} invited you`}
                      sub={`Code ${inv.code}`}
                      divider={i < shown.length - 1}
                      trailing={
                        <View style={s.actions}>
                          <IconButton
                            icon="close"
                            tone="muted"
                            filled={false}
                            label={`Dismiss invite from ${name}`}
                            onPress={() => dismiss(inv)}
                          />
                          <Button
                            label="Join"
                            variant="secondary"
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
            </Panel>
            {error?.at === 'invite' && <ErrorText text={error.text} />}
          </Animated.View>
        )}

        <Animated.View layout={rowLayout} style={s.section}>
          <SectionLabel>Join with a code</SectionLabel>
          <View style={s.joinRow}>
            <TextInput
              style={[s.codeInput, { borderColor: error?.at === 'code' ? c.danger : codeFocused ? c.accentFg : c.border }]}
              value={code}
              onChangeText={t => { setCode(cleanCode(t)); setError(null); }}
              placeholder="000000"
              placeholderTextColor={c.textMuted}
              selectionColor={c.accentFg}
              keyboardType="number-pad"
              inputAccessoryViewID={DONE_BAR_ID}
              maxLength={6}
              returnKeyType="go"
              onSubmitEditing={() => { void joinWith(code, 'code'); }}
              onFocus={() => setCodeFocused(true)}
              onBlur={() => setCodeFocused(false)}
              textContentType="oneTimeCode"
              accessibilityLabel="6-digit session code"
            />
            <PressableScale
              onPress={() => { void joinWith(code, 'code'); }}
              disabled={busy}
              haptic="light"
              accessibilityLabel={ready ? `Join session ${code}` : 'Join: enter the 6-digit code first'}
              style={s.joinBtn}
            >
              <Animated.View style={[s.joinFill, joinFill]}>
                {joiningCode !== null && joiningCode === code
                  ? <Txt variant="bodyStrong" tone="muted">Joining…</Txt>
                  : <Animated.Text maxFontSizeMultiplier={1.3} style={[s.joinLabel, joinText]}>Join</Animated.Text>}
              </Animated.View>
            </PressableScale>
          </View>
          {error?.at === 'code' && <ErrorText text={error.text} />}
        </Animated.View>

        <XPRules />
      </ScrollView>

      {/* Start sits in thumb reach; it steps aside while a code is being typed */}
      {!codeFocused && (
        <Animated.View
          entering={rowEnter}
          exiting={rowExit}
          style={[s.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}
        >
          {error?.at === 'create' && <ErrorText text={error.text} />}
          <Button
            label={`Start a ${LINKUP_NAME}`}
            icon="add"
            onPress={() => { void create(); }}
            loading={creating}
            disabled={busy && !creating}
            haptic="medium"
          />
        </Animated.View>
      )}
    </KeyboardAvoidingView>
  );
}

function ErrorText({ text }: { text: string }) {
  return <Txt variant="sub" tone="danger" accessibilityLiveRegion="polite">{text}</Txt>;
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  content: { paddingHorizontal: layout.screenPad, paddingTop: space.sm, paddingBottom: space.xxl, gap: space.xl },

  hero: { alignItems: 'center', gap: space.sm, paddingTop: space.md, paddingHorizontal: space.sm },
  heroIcon: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: c.panelHi,
    alignItems: 'center', justifyContent: 'center', marginBottom: space.xs,
  },

  section: { gap: space.sm },
  listPanel: { paddingVertical: 0 },
  divider: { borderBottomWidth: 1, borderBottomColor: c.line },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: layout.row, paddingVertical: space.sm },

  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },

  joinRow: { flexDirection: 'row', gap: space.sm },
  codeInput: {
    flex: 1, minWidth: 0, height: layout.buttonLg + 2, borderRadius: radius.md, borderWidth: 1,
    backgroundColor: c.panelHi, color: c.text, textAlign: 'center', paddingVertical: 0,
    ...type.numLg, letterSpacing: 6,
  },
  joinBtn: { width: 104, height: layout.buttonLg + 2 },
  joinFill: { flex: 1, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  joinLabel: type.bodyStrong,

  footer: {
    gap: space.sm, paddingHorizontal: layout.screenPad, paddingTop: space.md,
    backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line,
  },
}));
