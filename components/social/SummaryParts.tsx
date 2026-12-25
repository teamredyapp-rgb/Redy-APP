/**
 * Link Up summary parts: one card per person (sets, how much they moved, records)
 * and the bonus XP you earned together.
 */

import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { PlayerAvatar } from '@/components/PlayerAvatar';
import { shortVolume } from '@/components/train/format';
import { Button, Panel, Txt } from '@/components/ui';
import { Big, Row, SectionTitle, Three } from '@/components/ui/figures';
import { LINKUP_XP } from '@/constants/social';
import { fitLine } from '@/lib/bigNumber';
import type { LinkUpMember } from '@/lib/linkUp';
import { layout, makeStyles, useTheme } from '@/theme';
import { rowEnter, rowLayout } from './shared';

export type AddState = 'idle' | 'sending' | 'requested' | 'friends';

// ─── One person ────────────────────────────────────────────────────────────────

export function SquadCard({ member, name, face = name, me, canAdd, addState, onAdd, volume, unit, most }: {
  member: LinkUpMember;
  /** "You" for yourself. */
  name: string;
  /** Whose initials are on the face. */
  face?: string;
  me: boolean;
  canAdd: boolean;
  addState: AddState;
  onAdd: () => void;
  /** Already in the unit of whoever is looking. */
  volume: number;
  unit: string;
  /** Nobody in the group moved more. */
  most: boolean;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const done = !!member.finished_at;
  const own = me ? c.accent : c.violet;
  const records = member.pr_count;
  return (
    <Panel>
      <View style={s.top}>
        <PlayerAvatar id={member.user_id} name={face} me={me} ring badge={!done ? undefined : records > 0 ? 'pr' : 'done'} on={c.panel} />
        <View style={s.flex}>
          <Txt variant="bodyStrong" numberOfLines={1}>{name}</Txt>
          <Txt variant="sub" tone={done ? 'muted' : 'violet'} accessibilityLiveRegion="polite">{done ? 'Finished' : 'Still lifting'}</Txt>
        </View>
        {canAdd && (
          addState === 'requested' ? <Txt variant="numSm" tone="muted">Asked</Txt>
          : addState === 'friends' ? <Txt variant="numSm" tone="muted">Friends</Txt>
          : (
            <Button
              label="Add"
              variant="violet"
              size="md"
              loading={addState === 'sending'}
              onPress={onAdd}
              accessibilityLabel={`Add ${name} as a friend`}
            />
          )
        )}
      </View>
      <Three
        items={[
          { value: member.sets_done, label: member.sets_done === 1 ? 'Set' : 'Sets' },
          { value: shortVolume(volume), unit, label: most ? 'Moved, the most' : 'Moved', color: most ? own : undefined },
          { value: records, label: records === 1 ? 'Record' : 'Records', color: records > 0 ? own : undefined },
        ]}
      />
    </Panel>
  );
}

// ─── Bonus XP ──────────────────────────────────────────────────────────────────

/** What each reward is for, in the order they are listed. */
const REWARDS: [key: string, label: (xp: number) => string][] = [
  ['together', () => 'Finished together'],
  ['prs', xp => { const n = Math.round(xp / LINKUP_XP.perPR); return n === 1 ? 'Your record' : `Your ${n} records`; }],
  ['double_pr', () => 'Double PR'],
  ['full_squad', () => 'Everyone finished'],
];
const EARNED = 138;

export function BonusXP({ rewards, hasPartners, doublePRHint, width }: {
  rewards: Record<string, number>;
  hasPartners: boolean;
  /** Names of partners still lifting whose record would unlock Double PR, if any. */
  doublePRHint: string | null;
  /** Room for the big number. */
  width: number;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const rows = REWARDS.filter(([k]) => rewards[k]);
  const total = Object.values(rewards).reduce((a, b) => a + b, 0);
  const earned = `+${total}`;
  return (
    <Animated.View layout={rowLayout}>
      <SectionTitle>Bonus XP</SectionTitle>
      {rows.map(([k, label], i) => (
        <Animated.View key={k} entering={rowEnter} layout={rowLayout}>
          <Row first={i === 0} minHeight={54} title={label(rewards[k])} right={<Big size={26} color={c.violet}>+{rewards[k]}</Big>} />
        </Animated.View>
      ))}
      {total === 0 ? (
        <Txt variant="sub" tone="muted" accessibilityLiveRegion="polite">
          {hasPartners ? 'Adding it up' : 'Bonus XP needs at least one partner who logs sets.'}
        </Txt>
      ) : (
        <Animated.View entering={rowEnter} layout={rowLayout} style={s.earned} accessible accessibilityLiveRegion="polite" accessibilityLabel={`You earned ${total} XP`}>
          <Txt variant="bodyStrong">You earned</Txt>
          <Big size={fitLine(earned, width - layout.screenPad * 2, EARNED)} black line={0.82} color={c.violet} numberOfLines={1} maxFontSizeMultiplier={1} style={s.number}>
            {earned}
          </Big>
        </Animated.View>
      )}
      {!!doublePRHint && (
        <Txt variant="sub" tone="muted" style={{ marginTop: 14 }}>
          +{LINKUP_XP.doublePR} more if {doublePRHint} sets a record before finishing.
        </Txt>
      )}
    </Animated.View>
  );
}

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  top: {
    flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 13, marginBottom: 12,
    borderBottomWidth: 1, borderBottomColor: c.meterOff,
  },
  earned: { borderTopWidth: 1, borderTopColor: c.border, paddingTop: 18, marginTop: 4 },
  number: { marginTop: 10, marginLeft: -4 },
}));
