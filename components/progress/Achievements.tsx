/**
 * Achievements on the Progress screen: count, recently earned, category
 * filter and the badge grid, plus the badge detail sheet.
 */

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ListRow, Meter, Panel, PressableScale, SectionLabel, Txt } from '@/components/ui';
import { GlassFill } from '@/components/ui/Glass';
import { Sheet } from '@/components/ui/Sheet';
import { recentBadges, type BadgeCategory, type BadgeState, type UserStats } from '@/lib/achievements';
import { layout, makeStyles, minHit, radius, space, spring, useTheme } from '@/theme';
import {
  CATEGORIES,
  badgeFamilies,
  badgeProgress,
  badgeProgressText,
  categoryIcon,
  longDate,
  shortDate,
  type BadgeFamily,
} from './badges';

const GRID_GAP = space.md;
const MIN_CELL = 96;

// ─── Medal ─────────────────────────────────────────────────────────────────────

function Medal({ badge, size }: { badge: BadgeState; size: number }) {
  const { c } = useTheme();
  return (
    <View
      style={{
        width: size, height: size, borderRadius: size / 2,
        alignItems: 'center', justifyContent: 'center',
        backgroundColor: badge.unlocked ? c.accent : c.panelHi,
        borderWidth: 1,
        borderColor: badge.unlocked ? c.accentBorder : c.border,
      }}
    >
      <Ionicons
        name={categoryIcon(badge.category)}
        size={Math.round(size * 0.46)}
        color={badge.unlocked ? c.onAccent : c.textMuted}
      />
    </View>
  );
}

// ─── Grid cell ─────────────────────────────────────────────────────────────────

function BadgeCell({ family, width, stats, onOpen }: {
  family: BadgeFamily; width: number; stats: UserStats; onOpen: (b: BadgeState) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const { badge, earned, tiers } = family;
  const state = badge.unlocked ? 'earned' : 'locked';
  return (
    <PressableScale
      haptic="light"
      onPress={() => onOpen(badge)}
      accessibilityLabel={`${badge.name}, ${badge.tier}, ${state}${tiers > 1 ? `, ${earned} of ${tiers} tiers earned` : ''}`}
      accessibilityHint="Shows the badge details"
      style={[s.cell, { width }]}
    >
      <GlassFill radius={radius.lg} />
      <Medal badge={badge} size={52} />
      <Txt variant="subStrong" tone={badge.unlocked ? 'text' : 'muted'} numberOfLines={2} style={s.center}>
        {badge.name}
      </Txt>
      <View style={s.tierRow}>
        {!badge.unlocked && <Ionicons name="lock-closed-outline" size={13} color={c.textMuted} />}
        <Txt variant="label" tone={badge.unlocked ? 'accent' : 'muted'}>{badge.tier}</Txt>
      </View>
      {tiers > 1 && (
        <View style={s.dots}>
          {Array.from({ length: tiers }, (_, i) => (
            <View key={i} style={[s.dot, { backgroundColor: i < earned ? c.meterOn : c.meterOff }]} />
          ))}
        </View>
      )}
      {badge.unlocked ? (
        !!badge.unlockedAt && <Txt variant="caption" tone="muted">Earned {shortDate(badge.unlockedAt)}</Txt>
      ) : (
        <>
          <Txt variant="caption" tone="muted" numberOfLines={3} style={s.center}>{badge.requirement}</Txt>
          <View style={s.cellMeter}>
            <Meter value={badgeProgress(badge, stats)} segments={6} height={4} label={`${badge.name} progress`} />
          </View>
        </>
      )}
    </PressableScale>
  );
}

// ─── Category chips ────────────────────────────────────────────────────────────

function CategoryChips({ value, onChange }: {
  value: 'All' | BadgeCategory; onChange: (v: 'All' | BadgeCategory) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.chipScroll}
      contentContainerStyle={s.chipRow}
      accessibilityRole="tablist"
    >
      {CATEGORIES.map(cat => {
        const selected = cat === value;
        const fg = selected ? c.onAccent : c.text;
        return (
          <PressableScale
            key={cat}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={cat === 'All' ? 'All badges' : `${cat} badges`}
            onPress={() => { if (!selected) onChange(cat); }}
            haptic={selected ? undefined : 'select'}
            style={[s.chip, selected ? s.chipOn : s.chipOff]}
          >
            {cat !== 'All' && <Ionicons name={categoryIcon(cat, selected)} size={16} color={fg} />}
            <Txt variant={selected ? 'subStrong' : 'sub'} tone={selected ? 'onAccent' : 'text'}>{cat}</Txt>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

// ─── Section ───────────────────────────────────────────────────────────────────

export function AchievementsSection({ badges, stats, unlocked, total, onOpen }: {
  badges: BadgeState[];
  stats: UserStats;
  unlocked: number;
  total: number;
  onOpen: (b: BadgeState) => void;
}) {
  const s = useStyles();
  const { width } = useWindowDimensions();
  const [category, setCategory] = useState<'All' | BadgeCategory>('All');

  const recent = useMemo(() => recentBadges(badges), [badges]);
  const families = useMemo(
    () => badgeFamilies(category === 'All' ? badges : badges.filter(b => b.category === category)),
    [badges, category],
  );

  // Columns follow the current window width (rotation, split screen, tablets).
  const available = width - layout.screenPad * 2;
  const columns = Math.max(2, Math.floor((available + GRID_GAP) / (MIN_CELL + GRID_GAP)));
  const cellW = Math.floor((available - GRID_GAP * (columns - 1)) / columns);
  const rows: BadgeFamily[][] = [];
  for (let i = 0; i < families.length; i += columns) rows.push(families.slice(i, i + columns));

  return (
    <View>
      <View style={s.headRow}>
        <SectionLabel>Achievements</SectionLabel>
        <Txt variant="numSm" tone="muted" accessibilityLabel={`${unlocked} of ${total} badges earned`}>
          {unlocked} / {total}
        </Txt>
      </View>

      {recent.length > 0 && (
        <>
          <Txt variant="subStrong" tone="muted" style={s.subhead}>Recently earned</Txt>
          <Panel style={s.recentPanel}>
            {recent.map((b, i) => (
              <ListRow
                key={b.id}
                icon={categoryIcon(b.category)}
                title={b.name}
                sub={`${b.tier} · ${b.category}`}
                value={b.unlockedAt ? shortDate(b.unlockedAt) : undefined}
                onPress={() => onOpen(b)}
                haptic="light"
                divider={i < recent.length - 1}
                accessibilityLabel={`${b.name}, ${b.tier}, earned${b.unlockedAt ? ` ${longDate(b.unlockedAt)}` : ''}`}
              />
            ))}
          </Panel>
        </>
      )}

      <CategoryChips value={category} onChange={setCategory} />

      <Animated.View
        key={category}
        entering={FadeIn.springify().duration(spring.smooth.duration).dampingRatio(1)}
        style={s.grid}
      >
        {rows.map((row, r) => (
          <View key={r} style={s.gridRow}>
            {row.map(f => <BadgeCell key={f.badge.id} family={f} width={cellW} stats={stats} onOpen={onOpen} />)}
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

// ─── Detail sheet ──────────────────────────────────────────────────────────────

export function BadgeSheet({ badge, visible, stats, onClose }: {
  badge: BadgeState | null; visible: boolean; stats: UserStats; onClose: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  if (!badge) return null;
  const pct = Math.round(badgeProgress(badge, stats) * 100);
  return (
    <Sheet visible={visible} onClose={onClose} title={badge.name}>
      <View style={s.sheetHero}>
        <Medal badge={badge} size={76} />
        <Txt variant="label" tone={badge.unlocked ? 'accent' : 'muted'}>
          {badge.tier} · {badge.category}
        </Txt>
      </View>

      <Txt variant="body" style={s.sheetDesc}>{badge.description}</Txt>

      <View style={s.sheetBlock}>
        <SectionLabel>Requirement</SectionLabel>
        <Txt variant="bodyStrong">{badge.requirement}</Txt>
      </View>

      {badge.unlocked ? (
        <View style={[s.sheetBlock, s.earnedRow]}>
          <Ionicons name="checkmark-circle-outline" size={22} color={c.accentFg} />
          <Txt variant="bodyStrong">
            {badge.unlockedAt ? `Earned on ${longDate(badge.unlockedAt)}` : 'Earned'}
          </Txt>
        </View>
      ) : (
        <View style={s.sheetBlock}>
          <View style={s.headRow}>
            <SectionLabel>Progress</SectionLabel>
            <Txt variant="num">{pct}%</Txt>
          </View>
          <Meter value={pct / 100} label={`${badge.name} progress`} />
          <Txt variant="sub" tone="muted" style={s.progressText}>{badgeProgressText(badge, stats)}</Txt>
        </View>
      )}
    </Sheet>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(c => ({
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md },
  subhead: { marginBottom: space.sm },
  recentPanel: { paddingVertical: space.xs, marginBottom: space.xl },
  center: { textAlign: 'center' },

  chipScroll: { marginHorizontal: -layout.screenPad, marginBottom: space.lg },
  chipRow: { paddingHorizontal: layout.screenPad, gap: space.sm },
  chip: {
    height: minHit, minWidth: minHit, paddingHorizontal: space.lg, borderRadius: radius.pill,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs + 2, borderWidth: 1,
  },
  chipOn: { backgroundColor: c.accent, borderColor: c.accentBorder },
  chipOff: { backgroundColor: 'transparent', borderColor: c.border },

  grid: { gap: GRID_GAP },
  gridRow: { flexDirection: 'row', gap: GRID_GAP },
  cell: {
    borderRadius: radius.lg, alignItems: 'center',
    paddingVertical: space.lg, paddingHorizontal: space.sm, gap: space.xs + 2,
  },
  tierRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dots: { flexDirection: 'row', gap: space.xs },
  dot: { width: 6, height: 6, borderRadius: 3 },
  cellMeter: { alignSelf: 'stretch', paddingHorizontal: space.xs, marginTop: 'auto', paddingTop: space.xs },

  sheetHero: { alignItems: 'center', gap: space.md, paddingTop: space.sm, paddingBottom: space.lg },
  sheetDesc: { marginBottom: space.lg },
  sheetBlock: { borderTopWidth: 1, borderTopColor: c.line, paddingVertical: space.lg, gap: space.sm },
  earnedRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  progressText: { marginTop: space.xs },
}));
