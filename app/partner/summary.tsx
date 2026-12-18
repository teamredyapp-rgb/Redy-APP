/**
 * Link Up summary: everyone's numbers side by side, updating live as partners
 * finish, plus the bonus XP you earned. XP is claimed again whenever someone
 * finishes, so a partner's late PR still unlocks your Double PR.
 * Swipe-back is off for this screen (app/_layout.tsx); Done is the way out.
 */

import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FlashDock, rowLayout, useFlash } from '@/components/social/shared';
import { SafetySheet, type SafetyTarget } from '@/components/social/SafetySheet';
import { BonusXP, SquadCard, type AddState } from '@/components/social/SummaryParts';
import { Button, SectionLabel, Txt } from '@/components/ui';
import { LoadingState, Screen } from '@/components/ui/Screen';
import { LINKUP_NAME } from '@/constants/social';
import { goHome } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { claimLinkUpXP, fetchMyLinkUpXP, useLinkUpLive } from '@/lib/linkUp';
import { refreshProgress, useProgress } from '@/lib/progressData';
import { fetchFriends, sendFriendRequest } from '@/lib/social';
import { lbsToKg, weightLabel, type UnitSystem } from '@/lib/unitSystem';
import { haptic, layout, makeStyles, space, spring, useTheme } from '@/theme';

/** A double PR is an earned moment: the hero pops in on the bouncier spring. */
const heroPop = ZoomIn.springify().duration(spring.hero.duration).dampingRatio(spring.hero.dampingRatio);
const heroCalm = ZoomIn.springify().duration(spring.smooth.duration).dampingRatio(1);

export default function LinkUpSummary() {
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const { members, cards, loading } = useLinkUpLive(id, userId);
  const { data: progress } = useProgress();
  const [flash, showFlash] = useFlash();

  // Workouts are logged in lb; show volume in the viewer's own unit
  const units: UnitSystem = progress?.profile?.unit_system === 'metric' ? 'metric' : 'imperial';
  const toUnit = (lb: number) => (units === 'metric' ? lbsToKg(lb) : lb);

  const [rewards, setRewards] = useState<Record<string, number>>({});
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  const [addStates, setAddStates] = useState<Record<string, AddState>>({});
  const [safetyTarget, setSafetyTarget] = useState<SafetyTarget | null>(null);

  // Claim on open and every time someone else finishes
  const finishedKey = members.filter(m => m.finished_at).map(m => m.user_id).sort().join(',');
  const prevTotal = useRef(0);
  useEffect(() => {
    if (!id || !userId) return;
    void (async () => {
      await claimLinkUpXP(id).catch(() => 0);
      const r = await fetchMyLinkUpXP(id, userId).catch(() => ({}));
      setRewards(r);
      const total = Object.values(r).reduce((a, b) => a + b, 0);
      if (total > prevTotal.current) {
        if (prevTotal.current > 0) haptic('success');
        prevTotal.current = total;
        void refreshProgress(userId);
      }
    })();
  }, [id, userId, finishedKey]);

  useEffect(() => {
    fetchFriends().then(l => setFriendIds(new Set(l.map(f => f.id)))).catch(() => {});
  }, []);

  const me = members.find(m => m.user_id === userId);
  const others = members.filter(m => m.user_id !== userId);
  const doublePR = !!me && me.pr_count > 0 && others.some(o => o.pr_count > 0);
  const waiting = others.filter(o => !o.finished_at);
  const topVol = useMemo(() => Math.max(0, ...members.map(m => m.volume)), [members]);

  const firstName = (uid: string) => (uid === userId ? 'You' : cards.get(uid)?.display_name.split(' ')[0] ?? 'your partner');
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
  const sub = variant === 'double'
    ? 'You and your partner both set new records today.'
    : variant === 'together'
      ? `You trained with ${others.map(o => firstName(o.user_id)).join(', ')}.`
      : 'Your workout is saved.';

  return (
    <Screen>
      <FlashDock flash={flash} />
      <SafetySheet target={safetyTarget} onClose={() => setSafetyTarget(null)} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.hero}>
          <Txt variant="label" tone="accent">{LINKUP_NAME} complete</Txt>
          {variant !== 'loading' && (
            <Animated.View key={variant} entering={variant === 'double' ? heroPop : heroCalm} style={s.heroBody}>
              <View style={s.heroIcon}>
                <Ionicons name={variant === 'double' ? 'trending-up-outline' : 'people-outline'} size={30} color={c.accentFg} />
              </View>
              <Txt variant="display" accessibilityRole="header" style={s.center}>{title}</Txt>
              <Txt variant="body" tone="muted" style={s.center}>{sub}</Txt>
            </Animated.View>
          )}
        </View>

        {!ready ? <LoadingState label="Loading the squad" /> : (
          <>
            <Animated.View layout={rowLayout} style={s.section}>
              <SectionLabel>The squad</SectionLabel>
              {members.map((m, i) => {
                const isMe = m.user_id === userId;
                const name = isMe ? 'You' : cards.get(m.user_id)?.display_name ?? 'Partner';
                return (
                  <Animated.View
                    key={m.user_id}
                    entering={FadeInDown.springify().duration(spring.smooth.duration).dampingRatio(1).delay(80 + i * 60)}
                    layout={rowLayout}
                  >
                    <SquadCard
                      member={m}
                      name={name}
                      isMe={isMe}
                      canAdd={!isMe && !friendIds.has(m.user_id)}
                      addState={addStates[m.user_id] ?? 'idle'}
                      onAdd={() => { void addFriend(m.user_id, name); }}
                      volume={toUnit(m.volume)}
                      unit={weightLabel(units)}
                      topVolume={m.volume > 0 && m.volume === topVol && members.length > 1}
                    />
                    {!isMe && (
                      <Button
                        label="Report or block"
                        icon="flag-outline"
                        variant="outline"
                        size="md"
                        haptic="select"
                        onPress={() => setSafetyTarget({ id: m.user_id, name })}
                        accessibilityLabel={`Report or block ${name}`}
                        style={s.safety}
                      />
                    )}
                  </Animated.View>
                );
              })}
            </Animated.View>

            <BonusXP rewards={rewards} hasPartners={others.length > 0} doublePRHint={doublePRHint} />
          </>
        )}
      </ScrollView>

      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <Button label="Done" icon="checkmark" haptic="medium" onPress={() => goHome('/(tabs)')} />
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(c => ({
  content: { paddingHorizontal: layout.screenPad, paddingTop: space.lg, paddingBottom: space.xxl, gap: space.xl },
  center: { textAlign: 'center' },

  hero: { alignItems: 'center', gap: space.sm },
  heroBody: { alignItems: 'center', gap: space.sm },
  heroIcon: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: c.panelHi,
    alignItems: 'center', justifyContent: 'center', marginVertical: space.xs,
  },

  section: { gap: space.sm },
  safety: { alignSelf: 'flex-end', marginTop: space.xs, borderColor: 'transparent' },

  footer: {
    paddingHorizontal: layout.screenPad, paddingTop: space.md,
    backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line,
  },
}));
