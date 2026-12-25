/**
 * Badges on the Progress screen: six at first, and all of them by kind once you
 * ask. Tapping one tells you what it takes and how far along you are.
 */

import { useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { Button, PressableScale, Txt } from '@/components/ui';
import { Bar, SectionTitle } from '@/components/ui/figures';
import { Sheet } from '@/components/ui/Sheet';
import type { BadgeCategory, BadgeState, UserStats } from '@/lib/achievements';
import { layout, makeStyles, minHit } from '@/theme';
import { CATEGORIES, CATEGORY_LABEL, METAL, badgeShare, badgeTiles, longDate, progressText } from './badges';
import { Plate, PlateGrid } from './Plate';
import { Steps } from './Steps';

const FIRST = 6;
/** Room one plate needs. A tablet gets more than three to a row. */
const CELL = 150;

function Kinds({ value, onChange }: { value: 'All' | BadgeCategory; onChange: (v: 'All' | BadgeCategory) => void }) {
  const s = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.kinds}
      contentContainerStyle={{ paddingHorizontal: layout.screenPad, gap: 6 }}
      accessibilityRole="tablist"
      accessibilityLabel="Kind of badge"
    >
      {CATEGORIES.map(kind => {
        const on = kind === value;
        return (
          <PressableScale
            key={kind}
            haptic={on ? undefined : 'select'}
            onPress={() => { if (!on) onChange(kind); }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={CATEGORY_LABEL[kind]}
            style={[s.kind, on && s.kindOn]}
          >
            <Txt variant="subStrong" tone={on ? 'onAccent' : 'soft'} maxFontSizeMultiplier={1.4}>{CATEGORY_LABEL[kind]}</Txt>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

export function BadgesSection({ badges, stats, open, onOpenAll, onBadge }: {
  badges: BadgeState[];
  stats: UserStats;
  /** All of them, with the kinds to pick from. */
  open: boolean;
  onOpenAll: (open: boolean) => void;
  onBadge: (b: BadgeState) => void;
}) {
  const { width } = useWindowDimensions();
  const [kind, setKind] = useState<'All' | BadgeCategory>('All');
  const picked = open ? kind : 'All';
  const tiles = useMemo(() => badgeTiles(picked === 'All' ? badges : badges.filter(b => b.category === picked)), [badges, picked]);
  const columns = Math.max(3, Math.floor((width - layout.screenPad * 2) / CELL));

  return (
    <View>
      <SectionTitle note={`${badges.filter(b => b.unlocked).length} of ${badges.length}`}>Badges</SectionTitle>
      <View style={{ height: 8 }} />
      {open && <Kinds value={kind} onChange={setKind} />}
      <PlateGrid badges={open ? tiles : tiles.slice(0, Math.max(FIRST, columns))} stats={stats} columns={columns} onOpen={onBadge} />
      <Button
        label={open ? 'Show fewer' : 'See every badge'}
        variant="outline"
        haptic="select"
        onPress={() => { setKind('All'); onOpenAll(!open); }}
        style={{ marginTop: 22 }}
      />
    </View>
  );
}

// ─── One badge ─────────────────────────────────────────────────────────────────

export function BadgeSheet({ badge, badges, visible, stats, onClose }: {
  badge: BadgeState | null; badges: readonly BadgeState[]; visible: boolean; stats: UserStats; onClose: () => void;
}) {
  const s = useStyles();
  if (!badge) return null;
  const share = badgeShare(badge, stats);
  return (
    <Sheet visible={visible} onClose={onClose} title={badge.name}>
      <View style={s.hero}>
        <Plate badge={badge} stats={stats} size={148} />
        <Txt variant="label" style={{ color: METAL[badge.tier][1], marginTop: 14 }}>{badge.tier}</Txt>
      </View>
      <Txt variant="bodyStrong">{badge.requirement.replace(/\blbs\b/, 'lb')}</Txt>
      <Txt tone="soft" style={{ marginTop: 4, marginBottom: 18 }}>{badge.description.replace(/ — /g, ', ').replace(/\blbs\b/g, 'lb')}</Txt>
      {badge.unlocked ? (
        <Txt variant="numSm" tone="muted">{badge.unlockedAt ? `Earned on ${longDate(badge.unlockedAt)}` : 'Earned'}</Txt>
      ) : (
        <View style={{ gap: 8 }}>
          <Bar value={share} label={`${badge.name} progress`} />
          <Txt variant="numSm" tone="muted">{progressText(badge, stats)}</Txt>
        </View>
      )}
      <View style={{ marginTop: 22, marginBottom: 8 }}><Steps badge={badge} badges={badges} /></View>
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  kinds: { marginHorizontal: -layout.screenPad, marginBottom: 14, flexGrow: 0 },
  kind: {
    minHeight: minHit, paddingHorizontal: 13, borderRadius: minHit / 2, borderWidth: 1.5, borderColor: c.panelHiBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  kindOn: { backgroundColor: c.selected, borderColor: c.selected },
  hero: { alignItems: 'center', paddingTop: 10, paddingBottom: 18 },
}));
