/**
 * Link Up summary: everyone's numbers side by side, updating live as partners
 * finish, plus the bonus XP you earned. XP is claimed again whenever someone
 * finishes, so a partner's late PR still unlocks your Double PR.
 * Swipe-back is off for this screen (app/_layout.tsx); Done is the way out.
 */

import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FlashDock, rowLayout, useFlash, firstName as firstWord } from '@/components/social/shared';
import { SafetySheet, type SafetyTarget } from '@/components/social/SafetySheet';
import { BonusXP, SquadCard, type AddState } from '@/components/social/SummaryParts';
import { Button, Icon, PressableScale, Txt } from '@/components/ui';
import { PageName, SectionTitle } from '@/components/ui/figures';
import { LoadingState, Screen } from '@/components/ui/Screen';
import { LINKUP_NAME } from '@/constants/social';
import { goHome } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { claimLinkUpXP, fetchMyLinkUpXP, useLinkUpLive } from '@/lib/linkUp';
import { refreshProgress, useProgress } from '@/lib/progressData';
import { fetchFriends, sendFriendRequest } from '@/lib/social';
import { lbsToKg, weightLabel, type UnitSystem } from '@/lib/unitSystem';
import { haptic, layout, makeStyles, minHit, spring, useTheme } from '@/theme';

/** A double PR is an earned moment: the hero pops in on the bouncier spring. */
const heroPop = ZoomIn.springify().duration(spring.hero.duration).dampingRatio(spring.hero.dampingRatio);
const heroCalm = ZoomIn.springify().duration(spring.smooth.duration).dampingRatio(1);

export default function LinkUpSummary() {
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const { members, cards, loading } = useLinkUpLive(id, userId);
  const { data: progress } = useProgress();
  const [flash, showFlash] = useFlash();

  // Workouts are logged in lb; show volume in the viewer's own unit
  const units: UnitSystem = progress?.profile?.unit_system === 'metric' ? 'metric' : 'imperial';
  const toUnit = (lb: number) => (units === 'metric' ? lbsToKg(lb) : lb);

  const [rewards, setRewards] = useState<Record<string, number>>({});
  /** Who had finished, the last time the database added up the bonus. */
  const [countedFor, setCountedFor] = useState<string | null>(null);
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  const [addStates, setAddStates] = useState<Record<string, AddState>>({});
  const [safetyTarget, setSafetyTarget] = useState<SafetyTarget | null>(null);

  const me = members.find(m => m.user_id === userId);
  // Claim on open and every time someone else finishes
  const finishedKey = members.filter(m => m.finished_at).map(m => m.user_id).sort().join(',');
  /** Your own finish has not arrived: claiming sends it again, so do that after every look at the group. */
  const unsent = me && !me.finished_at ? members : null;
  const prevTotal = useRef(0);
  useEffect(() => {
    if (!id || !userId) return;
    void (async () => {
      const counted = await claimLinkUpXP(id, userId).then(() => true, () => false);
      const r = await fetchMyLinkUpXP(id, userId).catch(() => null);
      if (!r) return;
      setRewards(r);
      if (counted) setCountedFor(finishedKey);
      const total = Object.values(r).reduce((a, b) => a + b, 0);
      if (total > prevTotal.current) {
        if (prevTotal.current > 0) haptic('success');
        prevTotal.current = total;
        void refreshProgress(userId);
      }
    })();
  }, [id, userId, finishedKey, unsent]);

  useEffect(() => {
    fetchFriends().then(l => setFriendIds(new Set(l.map(f => f.id)))).catch(() => {});
  }, []);

  const others = members.filter(m => m.user_id !== userId);
  const doublePR = !!me && me.pr_count > 0 && others.some(o => o.pr_count > 0);
  const waiting = others.filter(o => !o.finished_at);
  const topVol = useMemo(() => Math.max(0, ...members.map(m => m.volume)), [members]);

  const firstName = (uid: string) => (uid === userId ? 'You' : firstWord(cards.get(uid)?.display_name) ?? 'your partner');
  // The bonus needs a partner's saved workout too. If you leave first, Today claims it for you.
  const bonusNote = others.length === 0 ? 'Bonus XP needs at least one partner who logs sets.'
    : waiting.length === others.length ? `Your bonus comes when ${waiting.map(w => firstName(w.user_id)).join(' or ')} finishes, if this is your first ${LINKUP_NAME} today.`
    : countedFor === finishedKey ? `No bonus for this one. ${LINKUP_NAME}s pay once a day, when you and a partner both save a workout.`
    : 'Adding it up';
  const doublePRHint = waiting.length > 0 && me && me.pr_count > 0 && !rewards.double_pr
    ? waiting.map(w => firstName(w.user_id)).join(' or ')
    : null;

  const addFriend = useCallback(async (uid: string, name: string) => {
    setAddStates(p => ({ ...p, [uid]: 'sending' }));
    try {
      const res = await sendFriendRequest(uid);
      haptic('success');
      setAddStates(p => ({ ...p, [uid]: res === 'accepted' || res === 'already_friends' ? 'friends' : 'requested' }));
    } catch {
      setAddStates(p => ({ ...p, [uid]: 'idle' }));
      showFlash(`Couldn’t send ${name} a friend request. Try again.`);
    }
  }, [showFlash]);

  const ready = !(loading && !members.length);
  const variant = !ready ? 'loading' : doublePR ? 'double' : others.length ? 'together' : 'solo';
  const title = variant === 'double' ? 'Double PR' : variant === 'together' ? 'Better together' : 'Session saved';
  const withRecord = others.filter(o => o.pr_count > 0).map(o => firstName(o.user_id));
  const sub = variant === 'double'
    ? `You and ${withRecord.join(' and ')} ${withRecord.length === 1 ? 'both' : 'all'} set new records today.`
    : variant === 'together'
      ? `You trained with ${others.map(o => firstName(o.user_id)).join(', ')}.`
      : 'Your workout is saved.';

  return (
    <Screen>
      <FlashDock flash={flash} />
      <SafetySheet target={safetyTarget} onClose={() => setSafetyTarget(null)} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Txt variant="button" tone="violet" style={s.kicker}>{LINKUP_NAME} complete</Txt>
        {variant !== 'loading' && (
          <Animated.View key={variant} entering={variant === 'double' ? heroPop : heroCalm}>
            <View style={s.disc}>
              <Icon name={variant === 'double' ? 'trending-up-outline' : variant === 'together' ? 'people-outline' : 'checkmark'} size={30} color={c.violet} />
            </View>
            <PageName center size={76} line={0.86}>{title}</PageName>
            <Txt tone="soft" style={s.sub}>{sub}</Txt>
          </Animated.View>
        )}

        {!ready ? <LoadingState label="Loading the squad" /> : (
          <>
            <Animated.View layout={rowLayout}>
              <SectionTitle style={{ marginBottom: 12 }}>The squad</SectionTitle>
              {members.map((m, i) => {
                const isMe = m.user_id === userId;
                const name = isMe ? 'You' : cards.get(m.user_id)?.display_name ?? 'Partner';
                return (
                  <Animated.View
                    key={m.user_id}
                    entering={FadeInDown.springify().duration(spring.smooth.duration).dampingRatio(1).delay(80 + i * 60)}
                    layout={rowLayout}
                    style={{ marginBottom: 10 }}
                  >
                    <SquadCard
                      member={m}
                      name={name}
                      face={cards.get(m.user_id)?.display_name}
                      me={isMe}
                      canAdd={!isMe && !friendIds.has(m.user_id)}
                      addState={addStates[m.user_id] ?? 'idle'}
                      onAdd={() => { void addFriend(m.user_id, name); }}
                      volume={toUnit(m.volume)}
                      unit={weightLabel(units)}
                      most={m.volume > 0 && m.volume === topVol && members.length > 1}
                    />
                    {!isMe && (
                      <PressableScale
                        haptic="select"
                        onPress={() => setSafetyTarget({ id: m.user_id, name })}
                        accessibilityLabel={`Report or block ${name}`}
                        style={s.safety}
                      >
                        <Icon name="flag-outline" size={22} color={c.text} />
                        <Txt variant="button">Report or block</Txt>
                      </PressableScale>
                    )}
                  </Animated.View>
                );
              })}
            </Animated.View>

            <BonusXP rewards={rewards} note={bonusNote} doublePRHint={doublePRHint} width={width} />
          </>
        )}
      </ScrollView>

      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}>
        <Button label="Done" icon="checkmark" haptic="medium" onPress={() => goHome('/(tabs)')} />
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(c => ({
  content: { paddingHorizontal: layout.screenPad, paddingTop: 2, paddingBottom: 28 },
  kicker: { textAlign: 'center', marginBottom: 12 },
  disc: {
    width: 64, height: 64, borderRadius: 32, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginBottom: 14,
    backgroundColor: c.violetDeep, borderWidth: 1.5, borderColor: c.violet,
  },
  sub: { textAlign: 'center', lineHeight: 23, marginTop: 8, marginHorizontal: 30 },
  safety: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 8, minHeight: minHit, marginTop: 10 },
  footer: { paddingHorizontal: layout.dockPad, paddingTop: 10, backgroundColor: c.bg },
}));
