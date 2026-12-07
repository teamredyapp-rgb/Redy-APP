/**
 * The Wrapped slides. Each is black (or the light twin) with one big mono number
 * in lime where there is one, a headline, and supporting facts grouped on a
 * panel. Slides that depend on data (favourite lift, progress, PRs, Link Up,
 * awards) are only in the list when there is something to show.
 */

import { Ionicons } from '@expo/vector-icons';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { Panel, SectionLabel, Txt } from '@/components/ui';
import { VoltOrb } from '@/components/VoltOrb';
import { LINKUP_NAME } from '@/constants/social';
import type { WrappedData } from '@/lib/wrapped';
import { levelFromXP } from '@/lib/xp';
import { font, makeStyles, space, useTheme } from '@/theme';
import { awardIcon, fmt, fmtBig, plural, timeIcon } from './format';
import { ShareCard } from './ShareCard';

export type SlideKind =
  | 'intro' | 'showedUp' | 'volume' | 'favorite' | 'progress' | 'prs'
  | 'rhythm' | 'linkup' | 'level' | 'awards' | 'summary';

export function buildSlides(d: WrappedData): SlideKind[] {
  const s: SlideKind[] = ['intro', 'showedUp', 'volume'];
  if (d.favorite) s.push('favorite');
  if (d.mostProgress) s.push('progress');
  if (d.prCount > 0 || d.topLifts.length) s.push('prs');
  s.push('rhythm');
  if (d.linkUps > 0) s.push('linkup');
  s.push('level');
  if (d.awards.some(a => a.earned)) s.push('awards');
  s.push('summary');
  return s;
}

const ORB_MAX = 180;
const AWARDS_SHOWN = 9;
const AWARD_COLUMNS = 3;

// ─── Building blocks ───────────────────────────────────────────────────────────

function Kicker({ children }: { children: ReactNode }) {
  const s = useStyles();
  return <SectionLabel style={s.kicker}>{children}</SectionLabel>;
}

/** The slide's one big number, in lime. Shrinks to fit rather than wrap. */
function Hero({ children, center }: { children: ReactNode; center?: boolean }) {
  const s = useStyles();
  return (
    <Txt
      variant="numXl"
      tone="accent"
      numberOfLines={1}
      adjustsFontSizeToFit
      maxFontSizeMultiplier={1}
      style={[s.hero, center && s.center]}
    >
      {children}
    </Txt>
  );
}

function Head({ children, center }: { children: ReactNode; center?: boolean }) {
  const s = useStyles();
  return <Txt variant="display" style={center && s.center}>{children}</Txt>;
}

function Body({ children }: { children: ReactNode }) {
  const s = useStyles();
  return <Txt variant="body" tone="muted" style={s.body}>{children}</Txt>;
}

/** Two or three figures side by side, divided by hairlines. */
function Stats({ items }: { items: { value: string; label: string }[] }) {
  const s = useStyles();
  return (
    <Panel style={s.stats}>
      {items.map((it, i) => (
        <View key={it.label} style={[s.stat, i > 0 && s.statDivider]}>
          <Txt variant="numLg" numberOfLines={1} adjustsFontSizeToFit>{it.value}</Txt>
          <Txt variant="caption" tone="muted">{it.label}</Txt>
        </View>
      ))}
    </Panel>
  );
}

// ─── Slides ────────────────────────────────────────────────────────────────────

function Intro({ d }: { d: WrappedData }) {
  return (
    <>
      <Kicker>Your year in lifting</Kicker>
      <Hero>{d.year}</Hero>
      <Head>was a big year.</Head>
      <Body>Let’s look at what you lifted, where you got stronger, and who you trained with.</Body>
    </>
  );
}

function ShowedUp({ d }: { d: WrappedData }) {
  const time = d.hours >= 1 ? `${fmt(Math.round(d.hours))} hours` : 'every minute counted';
  return (
    <>
      <Kicker>You showed up</Kicker>
      <Hero>{fmt(d.workouts)}</Hero>
      <Head>{plural(d.workouts, 'workout', 'workouts')}</Head>
      <Body>{fmt(d.activeDays)} days in the gym · {time} under the bar.</Body>
      <Stats
        items={[
          { value: fmt(d.totalSets), label: 'sets' },
          { value: fmtBig(d.totalReps), label: 'reps' },
          { value: `${Math.round((d.activeDays / 365) * 100)}%`, label: 'of days' },
        ]}
      />
    </>
  );
}

function Volume({ d }: { d: WrappedData }) {
  return (
    <>
      <Kicker>Total weight moved</Kicker>
      <Hero>{fmtBig(d.totalVolume)}</Hero>
      <Head>pounds</Head>
      <Body>{d.volumeCompare}</Body>
    </>
  );
}

function Favorite({ fav, muscle }: { fav: NonNullable<WrappedData['favorite']>; muscle: WrappedData['topMuscle'] }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <>
      <Kicker>Your go-to lift</Kicker>
      <Head>{fav.name}</Head>
      <Stats
        items={[
          { value: fmt(fav.sessions), label: 'sessions' },
          { value: fmt(fav.sets), label: 'sets' },
          ...(fav.bestWeight ? [{ value: `${fav.bestWeight}×${fav.bestReps}`, label: 'best set' }] : []),
        ]}
      />
      {muscle && (
        <View style={s.factRow}>
          <Ionicons name="body-outline" size={22} color={c.accentFg} />
          <Txt variant="body" style={s.factText}>
            Top muscle group: {muscle.name}, {muscle.pct}% of your sets
          </Txt>
        </View>
      )}
    </>
  );
}

function Progress({ p }: { p: NonNullable<WrappedData['mostProgress']> }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <>
      <Kicker>Most progress</Kicker>
      <Head>{p.name}</Head>
      <View style={s.fromTo} accessible accessibilityLabel={`From ${fmt(p.from)} pounds in your first session to a best of ${fmt(p.to)} pounds`}>
        <View>
          <Txt variant="numLg" tone="muted">{fmt(p.from)}</Txt>
          <Txt variant="caption" tone="muted">first session</Txt>
        </View>
        <Ionicons name="arrow-forward" size={24} color={c.textMuted} />
        <View>
          <Txt variant="numLg">{fmt(p.to)}</Txt>
          <Txt variant="caption" tone="muted">lbs best</Txt>
        </View>
      </View>
      <Hero>+{p.gainPct}%</Hero>
      <Body>+{fmt(p.gain)} lbs stronger than where you started.</Body>
    </>
  );
}

function Prs({ d }: { d: WrappedData }) {
  const s = useStyles();
  return (
    <>
      <Kicker>Personal records</Kicker>
      <Hero>{fmt(d.prCount)}</Hero>
      <Head>{plural(d.prCount, 'PR this year', 'PRs this year')}</Head>
      {d.topLifts.length > 0 && (
        <View style={s.block}>
          <SectionLabel style={s.blockLabel}>Heaviest lifts</SectionLabel>
          <Panel style={s.listPanel}>
            {d.topLifts.map((l, k) => (
              <View key={l.name} style={[s.listRow, k > 0 && s.listDivider]}>
                <Txt variant="numSm" tone="muted" style={s.rank}>{k + 1}</Txt>
                <Txt variant="bodyStrong" numberOfLines={1} style={s.flex}>{l.name}</Txt>
                <Txt variant="num">{fmt(l.weight)} × {l.reps}</Txt>
              </View>
            ))}
          </Panel>
        </View>
      )}
    </>
  );
}

function Rhythm({ d }: { d: WrappedData }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <>
      <Kicker>Your rhythm</Kicker>
      {d.timeOfDay && <Ionicons name={timeIcon(d.timeOfDay.label)} size={32} color={c.accentFg} style={s.icon} />}
      <Head>{d.favDay ? `${d.favDay} ${d.timeOfDay?.label ?? 'Lifter'}` : 'Steady'}</Head>
      <Stats
        items={[
          { value: `${d.weekStreak}`, label: plural(d.weekStreak, 'week streak', 'weeks in a row') },
          ...(d.bestMonth
            ? [{ value: d.bestMonth.name.slice(0, 3), label: `best month · ${d.bestMonth.workouts}` }]
            : []),
        ]}
      />
    </>
  );
}

function LinkUps({ d }: { d: WrappedData }) {
  const p = d.topPartner;
  return (
    <>
      <Kicker>Better together</Kicker>
      <Hero>{fmt(d.linkUps)}</Hero>
      <Head>{LINKUP_NAME}{d.linkUps === 1 ? '' : 's'}</Head>
      {p && (
        <Body>
          Your top training partner: {p.name}, {p.sessions} {plural(p.sessions, 'session', 'sessions')} together.
        </Body>
      )}
    </>
  );
}

function Level({ d, totalXP }: { d: WrappedData; totalXP: number }) {
  const s = useStyles();
  const { width } = useWindowDimensions();
  const { progress } = levelFromXP(totalXP);
  const maxed = d.level >= 100;
  const pct = Math.round(progress * 100);
  return (
    <View style={s.centered}>
      <VoltOrb
        size={Math.min(ORB_MAX, width * 0.45)}
        progress={maxed ? 1 : progress}
        accessibilityLabel={maxed ? `Level ${d.level}, the top level` : `Level ${d.level}, ${pct} percent of the way to level ${d.level + 1}`}
      />
      <Kicker>XP earned</Kicker>
      <Hero center>+{fmtBig(d.xpEarned)}</Hero>
      <Head center>Level {d.level} · {d.rank.title}</Head>
      <Txt variant="numSm" tone="muted" style={s.levelLine}>
        {maxed ? 'Top level' : `${pct}% of the way to level ${d.level + 1}`}
      </Txt>
    </View>
  );
}

function Awards({ d }: { d: WrappedData }) {
  const { c } = useTheme();
  const s = useStyles();
  const earned = d.awards.filter(a => a.earned);
  const shown = earned.slice(0, AWARDS_SHOWN);
  const rows: (typeof shown)[] = [];
  for (let i = 0; i < shown.length; i += AWARD_COLUMNS) rows.push(shown.slice(i, i + AWARD_COLUMNS));
  return (
    <>
      <Kicker>Awards unlocked · {earned.length}/{d.awards.length}</Kicker>
      <View style={s.grid}>
        {rows.map((row, r) => (
          <View key={r} style={s.gridRow}>
            {row.map(a => (
              <Panel key={a.id} style={s.award}>
                <Ionicons name={awardIcon(a.id)} size={22} color={c.accentFg} />
                <Txt variant="subStrong" numberOfLines={2}>{a.title}</Txt>
                <Txt variant="caption" tone="muted" numberOfLines={3}>{a.desc}</Txt>
              </Panel>
            ))}
            {/* Keep columns the same width on a short last row. */}
            {Array.from({ length: AWARD_COLUMNS - row.length }, (_, k) => <View key={`gap${k}`} style={s.flex} />)}
          </View>
        ))}
      </View>
    </>
  );
}

// ─── Switch ────────────────────────────────────────────────────────────────────

export function Slide({
  kind, d, totalXP, cardRef,
}: { kind: SlideKind; d: WrappedData; totalXP: number; cardRef: RefObject<ComponentRef<typeof View> | null> }) {
  const s = useStyles();
  let body: ReactNode;
  switch (kind) {
    case 'intro': body = <Intro d={d} />; break;
    case 'showedUp': body = <ShowedUp d={d} />; break;
    case 'volume': body = <Volume d={d} />; break;
    case 'favorite': body = d.favorite && <Favorite fav={d.favorite} muscle={d.topMuscle} />; break;
    case 'progress': body = d.mostProgress && <Progress p={d.mostProgress} />; break;
    case 'prs': body = <Prs d={d} />; break;
    case 'rhythm': body = <Rhythm d={d} />; break;
    case 'linkup': body = <LinkUps d={d} />; break;
    case 'level': body = <Level d={d} totalXP={totalXP} />; break;
    case 'awards': body = <Awards d={d} />; break;
    case 'summary': body = <ShareCard d={d} cardRef={cardRef} />; break;
  }
  return <View style={s.slide}>{body}</View>;
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(c => ({
  slide: { flex: 1, justifyContent: 'center', paddingBottom: space.xl },
  kicker: { marginBottom: space.sm },
  // Bigger than numXl: the one number each slide is about.
  hero: { fontFamily: font.monoMedium, fontSize: 88, lineHeight: 96, letterSpacing: -2 },
  center: { textAlign: 'center' },
  centered: { alignItems: 'center', gap: space.xs },
  body: { marginTop: space.md },
  icon: { marginBottom: space.sm },
  flex: { flex: 1 },

  stats: { flexDirection: 'row', padding: 0, marginTop: space.xxl },
  stat: { flex: 1, padding: space.lg, gap: 2 },
  statDivider: { borderLeftWidth: 1, borderLeftColor: c.line },

  factRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.xl },
  factText: { flex: 1 },

  fromTo: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginTop: space.xl, marginBottom: space.sm },

  block: { marginTop: space.xxl },
  blockLabel: { marginBottom: space.sm },
  listPanel: { paddingVertical: 0 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52 },
  listDivider: { borderTopWidth: 1, borderTopColor: c.line },
  rank: { width: 20 },

  levelLine: { marginTop: space.xs, textAlign: 'center' },

  grid: { gap: space.sm, marginTop: space.sm },
  gridRow: { flexDirection: 'row', gap: space.sm },
  award: { flex: 1, padding: space.md, gap: space.xs },
}));
