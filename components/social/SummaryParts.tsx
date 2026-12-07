/**
 * Link Up summary parts: one card per person (status, add friend, sets /
 * volume / PRs) and the bonus XP breakdown.
 */

import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button, Panel, SectionLabel, Txt, type IconName } from '@/components/ui';
import { LINKUP_XP } from '@/constants/social';
import type { LinkUpMember } from '@/lib/linkUp';
import { makeStyles, space, useTheme } from '@/theme';
import { StatusTag } from './FriendsParts';
import { rowEnter, rowLayout } from './shared';

export type AddState = 'idle' | 'sending' | 'requested' | 'friends';

const REWARD_LABEL: Record<string, string> = {
  together: 'Finished together',
  prs: 'Your PRs',
  double_pr: 'Double PR',
  full_squad: 'Full squad',
};

const fmtVol = (v: number) => (v >= 10_000 ? `${(v / 1000).toFixed(1)}k` : Math.round(v).toLocaleString());

// ─── One person ────────────────────────────────────────────────────────────────

export function SquadCard({
  member, name, isMe, canAdd, addState, onAdd, volume, unit, topVolume,
}: {
  member: LinkUpMember;
  /** Full display name ("You" for yourself). */
  name: string;
  isMe: boolean;
  canAdd: boolean;
  addState: AddState;
  onAdd: () => void;
  /** Volume already converted to the viewer's unit. */
  volume: number;
  unit: string;
  topVolume: boolean;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const done = !!member.finished_at;
  return (
    <Panel style={s.card}>
      <View style={s.top}>
        <PlayerAvatar
          id={member.user_id}
          name={name}
          size={44}
          ring={isMe ? c.accentFg : undefined}
          badge={done ? (member.pr_count > 0 ? 'pr' : 'done') : undefined}
        />
        <View style={s.flex}>
          <Txt variant="bodyStrong" numberOfLines={1}>{name}</Txt>
          <Txt variant="sub" tone={done ? 'muted' : 'accent'} accessibilityLiveRegion="polite">
            {done ? 'Finished' : 'Still lifting'}
          </Txt>
        </View>
        {canAdd && (
          addState === 'requested' ? <StatusTag icon="time-outline" label="Requested" />
          : addState === 'friends' ? <StatusTag icon="checkmark-circle-outline" label="Friends" />
          : (
            <Button
              label="Add"
              icon="person-add-outline"
              variant="secondary"
              size="md"
              loading={addState === 'sending'}
              onPress={onAdd}
              accessibilityLabel={`Add ${name} as a friend`}
            />
          )
        )}
      </View>
      <View style={s.stats}>
        <Stat label="Sets" value={String(member.sets_done)} />
        <Stat
          label={topVolume ? 'Volume · top' : 'Volume'}
          value={fmtVol(volume)}
          unit={unit}
          icon={topVolume ? 'ribbon-outline' : undefined}
          a11y={`Volume ${Math.round(volume)} ${unit}${topVolume ? ', the most in the group' : ''}`}
        />
        <Stat label="PRs" value={String(member.pr_count)} accent={member.pr_count > 0} />
      </View>
    </Panel>
  );
}

function Stat({ label, value, unit, accent, icon, a11y }: {
  label: string; value: string; unit?: string; accent?: boolean;
  icon?: IconName; a11y?: string;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.stat} accessible accessibilityLabel={a11y ?? `${label} ${value}`}>
      <View style={s.statValue}>
        <Txt variant="numLg" tone={accent ? 'accent' : 'text'}>{value}</Txt>
        {!!unit && <Txt variant="caption" tone="muted">{unit}</Txt>}
        {icon && <Ionicons name={icon} size={18} color={c.accentFg} />}
      </View>
      <Txt variant="caption" tone="muted">{label}</Txt>
    </View>
  );
}

// ─── Bonus XP ──────────────────────────────────────────────────────────────────

export function BonusXP({ rewards, hasPartners, doublePRHint }: {
  rewards: Record<string, number>;
  hasPartners: boolean;
  /** Names of partners still lifting whose PR would unlock Double PR, if any. */
  doublePRHint: string | null;
}) {
  const s = useStyles();
  const rows = Object.keys(REWARD_LABEL).filter(k => rewards[k]);
  const total = Object.values(rewards).reduce((a, b) => a + b, 0);
  return (
    <Animated.View layout={rowLayout} style={s.section}>
      <SectionLabel>Bonus XP</SectionLabel>
      <Panel style={s.xpPanel}>
        {rows.map(k => (
          <Animated.View key={k} entering={rowEnter} layout={rowLayout} style={[s.xpRow, s.divider]}>
            <Txt variant="body">{REWARD_LABEL[k]}</Txt>
            <Txt variant="num" tone="accent">+{rewards[k]}</Txt>
          </Animated.View>
        ))}
        {total === 0 ? (
          <Txt variant="sub" tone="muted" style={s.xpEmpty} accessibilityLiveRegion="polite">
            {hasPartners ? 'Calculating…' : 'Bonus XP needs at least one partner who logs sets.'}
          </Txt>
        ) : (
          <Animated.View entering={rowEnter} layout={rowLayout} style={s.xpRow} accessibilityLiveRegion="polite">
            <Txt variant="bodyStrong">Total</Txt>
            <Txt variant="numLg" tone="accent">+{total} XP</Txt>
          </Animated.View>
        )}
        {!!doublePRHint && (
          <Txt variant="sub" tone="muted" style={s.hint}>
            +{LINKUP_XP.doublePR} more unlocks if {doublePRHint} hits a PR before finishing.
          </Txt>
        )}
      </Panel>
    </Animated.View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(c => ({
  flex: { flex: 1, gap: 2 },
  section: { gap: space.sm },
  card: { gap: space.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stats: { flexDirection: 'row', paddingTop: space.md, borderTopWidth: 1, borderTopColor: c.line },
  stat: { flex: 1, gap: 2 },
  statValue: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },

  xpPanel: { paddingVertical: space.xs },
  xpRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingVertical: space.sm },
  divider: { borderBottomWidth: 1, borderBottomColor: c.line },
  xpEmpty: { paddingVertical: space.md },
  hint: { paddingBottom: space.md },
}));
