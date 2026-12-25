/**
 * The Wrapped slides. Each one says a single thing about the year, as big as the screen
 * allows. Slides that depend on data (favourite lift, progress, records, Link Up, badges)
 * are only in the list when there is something to show.
 */

import { Image } from 'expo-image';
import { useMemo, type ComponentRef, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { byWorth, METAL } from '@/components/progress/badges';
import { PlateGrid } from '@/components/progress/Plate';
import { Txt } from '@/components/ui';
import { ArtLayer } from '@/components/ui/ArtPage';
import { Bar, Big, ColourKey, Three, Unit } from '@/components/ui/figures';
import type { BodyView } from '@/constants/bodyPictures';
import { hasFigure } from '@/constants/figures';
import { LINKUP_NAME } from '@/constants/social';
import type { BadgeState, UserStats } from '@/lib/achievements';
import { fitLine, fitName } from '@/lib/bigNumber';
import { HEAT, liftLook } from '@/lib/muscles';
import { initials } from '@/lib/social';
import type { WrappedData } from '@/lib/wrapped';
import { levelFromXP } from '@/lib/xp';
import { palettes, useTheme } from '@/theme';
import { countWord, dotsOf, fmt, fmtBig, monthList, plural, shareOf } from './format';
import { ShareCard } from './ShareCard';
import { DARK_INK, HugeNumber, PAD, Say, Sheet, SHORT, Title, useStage, Words } from './stage';
import { StripedYear, YearBodies } from './YearArt';

export type SlideKind =
  | 'intro' | 'showedUp' | 'volume' | 'favorite' | 'progress' | 'prs'
  | 'rhythm' | 'linkup' | 'level' | 'badges' | 'summary';

/** Everything the story is told from. */
export interface Story {
  d: WrappedData;
  totalXP: number;
  /** What the profile says, for the picture on the first slide. */
  gender: string | null | undefined;
  /** First name, for the card you share. */
  name: string;
  badges: readonly BadgeState[];
  stats: UserStats;
}

/** The badges you had by the end of that year. */
const badgesBy = ({ badges, d }: Story) => badges.filter(b => b.unlocked && (b.unlockedAt ?? '') <= `${d.year}-12-31`);

export function buildSlides(story: Story): SlideKind[] {
  const { d } = story;
  const s: SlideKind[] = ['intro', 'showedUp', 'volume'];
  if (d.favorite) s.push('favorite');
  if (d.mostProgress) s.push('progress');
  if (d.prCount > 0 || d.topLifts.length) s.push('prs');
  s.push('rhythm');
  if (d.linkUps > 0) s.push('linkup');
  s.push('level');
  if (badgesBy(story).length > 0) s.push('badges');
  s.push('summary');
  return s;
}

/** Slides filled with one colour. Whatever is on top of them turns black. */
export const FILL: Partial<Record<SlideKind, string>> = { showedUp: palettes.dark.accent, prs: palettes.dark.danger };

// ─── 1. The year ───────────────────────────────────────────────────────────────

const YEAR_KEY = [
  { color: HEAT.main, label: 'Most sets' }, { color: HEAT.lots, label: 'A lot' },
  { color: HEAT.some, label: 'Some' }, { color: HEAT.few, label: 'Few' },
];

function Intro({ d, gender }: Story) {
  const { k, room } = useStage();
  if (!hasFigure(gender)) {
    return (
      <Words art={<StripedYear d={d} />}>
        <Title size={fitLine('was a big year', room + 2, 59 * k)}>was a big year</Title>
        <Say style={{ marginTop: 14 * k }}>{d.muscles.length > 0 ? 'One stripe per muscle. Taller means more sets.' : 'What you lifted, where you got stronger, and who you trained with.'}</Say>
      </Words>
    );
  }
  return (
    <Words art={<YearBodies d={d} gender={gender} />}>
      <Title size={fitLine('was a big', room, 92 * k)} end="year">was a big</Title>
      <Say style={{ marginTop: 14 * k, marginBottom: 16 * k }}>What you lifted, where you got stronger, and who you trained with.</Say>
      <ColourKey items={YEAR_KEY} />
    </Words>
  );
}

// ─── 2. You showed up ──────────────────────────────────────────────────────────

function ShowedUp({ d }: Story) {
  const { k, room } = useStage();
  const ink = DARK_INK;
  const hours = Math.round(d.hours);
  return (
    <Words fill={FILL.showedUp}>
      <Say color={ink.muted}>You showed up</Say>
      <HugeNumber n={d.workouts} width={room} maxHeight={308 * k} color={ink.text} style={{ marginTop: 5 * k, marginBottom: 10 * k }} />
      <Title size={96 * k} color={ink.text}>{plural(d.workouts, 'time', 'times')}</Title>
      <Say color={ink.muted} style={{ marginTop: 14 * k }}>{hours >= 1 ? `${fmt(hours)} ${plural(hours, 'hour', 'hours')} under the bar.` : 'Every minute counted.'}</Say>
      <View style={[styles.three, { borderTopColor: ink.line }]}>
        <Three
          ink={ink}
          items={[
            { value: fmt(d.totalSets), label: 'Sets' },
            { value: fmt(d.totalReps), label: 'Reps' },
            { value: `${Math.round((d.activeDays / 365) * 100)}%`, label: 'Of the year' },
          ]}
        />
      </View>
    </Words>
  );
}

// ─── 3. All the weight ─────────────────────────────────────────────────────────

const COLUMNS = 26;
const DOT_GAP = 3.4;
/** Dark, middle and light: the first month to the last. */
const SHADES = [[168, 94, 18], [255, 159, 46], [255, 201, 135]] as const;

function shade(i: number, of: number): string {
  if (of === 1) return `rgb(${SHADES[1].join(',')})`;
  const at = (i / (of - 1)) * 2;
  const from = SHADES[Math.min(Math.floor(at), 1)];
  const to = SHADES[Math.min(Math.floor(at), 1) + 1];
  const mix = at - Math.min(Math.floor(at), 1);
  return `rgb(${from.map((v, j) => Math.round(v + (to[j] - v) * mix)).join(',')})`;
}

/** One dot for every so many pounds, month after month in its own shade. */
function Dots({ months, room }: { months: readonly { name: string; dots: number }[]; room: number }) {
  const r = (room - DOT_GAP * (COLUMNS - 1)) / COLUMNS / 2;
  const pitch = r * 2 + DOT_GAP;
  const total = months.reduce((n, m) => n + m.dots, 0);
  const height = Math.ceil(total / COLUMNS) * pitch - DOT_GAP;
  return (
    <Svg width={room} height={height}>
      {months.map((m, i) => {
        const before = months.slice(0, i).reduce((n, x) => n + x.dots, 0);
        const path = Array.from({ length: m.dots }, (_, j) => {
          const at = before + j;
          const [x, y] = [(at % COLUMNS) * pitch, Math.floor(at / COLUMNS) * pitch + r];
          return `M${x.toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;
        }).join('');
        return <Path key={m.name} d={path} fill={shade(i, months.length)} />;
      })}
    </Svg>
  );
}

function Volume({ d }: Story) {
  const { c } = useTheme();
  const { k, room } = useStage();
  const { each, months } = useMemo(() => dotsOf(d.monthVolume), [d.monthVolume]);
  const total = fmtBig(d.totalVolume);
  return (
    <Words>
      {months.length > 0 && (
        <>
          <Dots months={months} room={Math.min(room, (393 - PAD * 2) * k)} />
          <Txt variant="numSm" tone="muted" maxFontSizeMultiplier={1.2} style={{ marginTop: 12 * k, marginBottom: 26 * k, lineHeight: 18 }}>
            One dot is {fmt(each)} lb.{months.length > 1 && ` The shades are ${monthList(months.map(m => m.name))}.`}
          </Txt>
        </>
      )}
      <Say>All the weight you moved</Say>
      <View style={{ marginTop: 10 * k, marginBottom: 10 * k }}>
        <Big size={fitLine(total, room + 2, 184 * k)} black line={0.8} color={c.orange} maxFontSizeMultiplier={1} numberOfLines={1} style={{ letterSpacing: -2 * k }}>{total}</Big>
      </View>
      <Title size={96 * k}>pounds</Title>
      <Say style={{ marginTop: 14 * k }}>{d.volumeCompare}</Say>
    </Words>
  );
}

// ─── 4. The favourite ──────────────────────────────────────────────────────────

/** From behind, the arm that works is on the left of its picture. */
const SHIFT: Partial<Record<BodyView, number>> = { triceps: 42 };

function Favorite({ d, fav }: Story & { fav: NonNullable<WrappedData['favorite']> }) {
  const { c } = useTheme();
  const { k, room } = useStage();
  const look = useMemo(() => liftLook(fav), [fav]);
  return (
    <Words art={<ArtLayer art={{ look, width: 500, top: 72, shift: SHIFT[look.view], fade: [[0, 0], [0.38, 0], [0.53, 0.8], [0.6, 1]], softTop: true }} />}>
      <Say>The lift you kept coming back to</Say>
      <Title size={fitName(fav.name, room, 80 * k)} style={{ marginTop: 14 * k }}>{fav.name}</Title>
      <View style={styles.three}>
        <Three
          items={[
            { value: fmt(fav.sessions), label: plural(fav.sessions, 'Workout', 'Workouts'), color: c.accent },
            { value: fmt(fav.sets), label: plural(fav.sets, 'Set', 'Sets'), color: c.accent },
            ...(fav.bestWeight ? [{ value: `${fav.bestWeight} × ${fav.bestReps}`, label: 'Best set', color: c.accent }] : []),
          ]}
        />
      </View>
      {d.topMuscle && <Say size={17} style={{ marginTop: 20 * k }}>{d.topMuscle.name} got the most sets overall, {shareOf(d.topMuscle.pct)}.</Say>}
    </Words>
  );
}

// ─── 5. Stronger ───────────────────────────────────────────────────────────────

const DARK_GREEN = '#24463A';
const BEST_BAR = 226;

function Progress({ p }: { p: NonNullable<WrappedData['mostProgress']> }) {
  const { c } = useTheme();
  const { k, room } = useStage();
  const bars = [
    { value: p.from, label: 'First session, lb', size: 64, color: c.textMuted, fill: DARK_GREEN, tone: 'muted' as const },
    { value: p.to, label: 'Best so far, lb', size: 96, color: c.good, fill: c.good, tone: 'text' as const },
  ];
  return (
    <Words>
      <Say>You got stronger here</Say>
      <Title size={fitName(p.name, room, 92 * k)} style={{ marginTop: 12 * k }}>{p.name}</Title>
      <View style={[styles.bars, { marginTop: 34 * k, marginBottom: 24 * k }]}>
        {bars.map(b => (
          <View key={b.label} accessible accessibilityLabel={`${b.label}: ${fmt(b.value)}`} style={{ flex: 1 }}>
            <Big size={fitLine(fmt(b.value), (room - 12) / 2, b.size * k)} black color={b.color} maxFontSizeMultiplier={1} numberOfLines={1}>{fmt(b.value)}</Big>
            <View style={{ height: Math.max(BEST_BAR * (b.value / p.to), 34) * k, marginTop: 8 * k, borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: b.fill }} />
            <Txt variant="numSm" tone={b.tone} maxFontSizeMultiplier={1.2} style={{ fontSize: 16, marginTop: 10 * k }}>{b.label}</Txt>
          </View>
        ))}
      </View>
      <View style={styles.gain}>
        <Big size={56 * k} black color={c.good} maxFontSizeMultiplier={1}>+{p.gainPct}%</Big>
        <Say>in {countWord(p.weeks)} {plural(p.weeks, 'week', 'weeks')}</Say>
      </View>
    </Words>
  );
}

// ─── 6. Records ────────────────────────────────────────────────────────────────

function Prs({ d }: Story) {
  const { k, room } = useStage();
  const ink = DARK_INK;
  return (
    <Words fill={FILL.prs}>
      {d.prCount > 0 && <HugeNumber n={d.prCount} width={room} maxHeight={232 * k} color={ink.text} style={{ marginLeft: 3, marginBottom: 10 * k }} />}
      <Title size={(d.prCount > 0 ? 96 : 80) * k} color={ink.text}>{d.prCount > 0 ? plural(d.prCount, 'record', 'records') : 'Your heaviest'}</Title>
      <View style={{ height: 22 * k }} />
      {d.topLifts.map(l => (
        <View key={l.name} accessible accessibilityLabel={`${l.name}, ${l.weight} pounds for ${l.reps}`} style={[styles.lift, { minHeight: 58 * k, borderTopColor: ink.line }]}>
          <Txt variant="heading" numberOfLines={2} maxFontSizeMultiplier={1.1} style={{ flex: 1, color: ink.text }}>{l.name}</Txt>
          <Big size={30} color={ink.text} numberOfLines={1} maxFontSizeMultiplier={1.1}>
            {fmt(l.weight)}<Unit color={ink.muted}>lb</Unit><Unit color={ink.muted}>× </Unit>{l.reps}<Unit color={ink.muted}>{plural(Number(l.reps), 'rep', 'reps')}</Unit>
          </Big>
        </View>
      ))}
    </Words>
  );
}

// ─── 7. Rhythm ─────────────────────────────────────────────────────────────────

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const QUIET_DAY = '#4A4018';
const DAY_BAR = 153;

function Rhythm({ d }: Story) {
  const { c } = useTheme();
  const { k, room } = useStage();
  const kind = (d.timeOfDay?.label ?? 'Lifter').replace(/-/g, ' ');
  const day = d.favDay ?? 'Any day';
  const size = Math.min(fitName(day, room, 94 * k, 1), fitName(kind, room, 94 * k, 2));
  const busiest = Math.max(...d.dayCounts, 1);
  return (
    <Words>
      <Say>Your day, your time</Say>
      <Title size={size} color={c.warn} style={{ marginTop: 14 * k }}>{day}</Title>
      <Title size={size}>{kind}</Title>
      <View style={[styles.week, { marginTop: 34 * k }]}>
        {d.dayCounts.map((n, i) => {
          const on = DAYS[i] === d.favDay;
          return (
            <View key={DAYS[i]} accessible accessibilityLabel={`${DAYS[i]}: ${n} ${plural(n, 'workout', 'workouts')}`} style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ alignSelf: 'stretch', height: Math.max((n / busiest) * DAY_BAR, 4) * k, borderRadius: 8, backgroundColor: on ? c.warn : QUIET_DAY }} />
              <Txt variant="label" maxFontSizeMultiplier={1.2} style={{ marginTop: 8 * k, color: on ? c.warn : c.textMuted }}>{DAYS[i][0]}</Txt>
            </View>
          );
        })}
      </View>
      <View style={styles.three}>
        <Three
          items={[
            { value: fmt(d.weekStreak), unit: plural(d.weekStreak, 'week', 'weeks'), label: 'In a row' },
            ...(d.bestMonth
              ? [{ value: d.bestMonth.name.slice(0, 3), label: `Best month, ${d.bestMonth.workouts} ${plural(d.bestMonth.workouts, 'workout', 'workouts')}` }]
              : []),
          ]}
        />
      </View>
    </Words>
  );
}

// ─── 8. Link Ups ───────────────────────────────────────────────────────────────

const FACE = 64;

function LinkUps({ d }: Story) {
  const { c } = useTheme();
  const { k, room } = useStage();
  const p = d.topPartner;
  return (
    <Words
      fill="#0D0A1A"
      art={
        <>
          <Sheet>
            <Image
              source={require('@/assets/images/link-up-figure.webp')}
              contentFit="fill"
              style={{ position: 'absolute', top: 110 * k, left: 63 * k, width: 440 * k, height: 656 * k }}
            />
          </Sheet>
          <View style={[StyleSheet.absoluteFill, styles.linkUpFade]} />
        </>
      }
    >
      {p && (
        <View style={[styles.face, { marginBottom: 26 * k, backgroundColor: c.violetFace }]}>
          <Big size={54} color={c.violetText} maxFontSizeMultiplier={1}>{initials(p.name)}</Big>
        </View>
      )}
      <HugeNumber n={d.linkUps} width={room} maxHeight={268 * k} color={c.violet} style={{ marginLeft: 8 * k, marginBottom: 10 * k }} />
      <Title size={fitName(`${LINKUP_NAME}s`, room, 96 * k, 1)}>{plural(d.linkUps, LINKUP_NAME, `${LINKUP_NAME}s`)}</Title>
      {p && (
        <Say color={c.violetText} style={{ marginTop: 16 * k }}>
          {p.name} was your top partner. You trained together {p.sessions === 1 ? 'once' : `${p.sessions} times`}.
        </Say>
      )}
    </Words>
  );
}

// ─── 9. Level ──────────────────────────────────────────────────────────────────

const TOP_LEVEL = 100;
/** Where the number stands behind the words: from the close button down to them. */
const LEVEL = { top: 113, height: 491, width: 353 };

function Level({ d, totalXP }: Story) {
  const { c } = useTheme();
  const { k, room } = useStage();
  const { progress } = levelFromXP(totalXP);
  const maxed = d.level >= TOP_LEVEL;
  const pct = Math.round(progress * 100);
  const earned = `+${fmtBig(d.xpEarned)} XP`;
  return (
    <Words
      art={
        <Sheet>
          <View style={[styles.levelNumber, { top: LEVEL.top * k, height: LEVEL.height * k }]}>
            <HugeNumber n={d.level} width={LEVEL.width * k} maxHeight={LEVEL.height * k} color={c.violet} />
          </View>
          <View style={[StyleSheet.absoluteFill, styles.levelFade]} />
        </Sheet>
      }
    >
      <Say>You earned</Say>
      <Title size={fitLine(earned, room, 100 * k)} color={c.accent} style={{ marginTop: 10 * k, marginBottom: 18 * k }}>{earned}</Title>
      <View style={styles.levelLine}>
        <Txt variant="numSm" maxFontSizeMultiplier={1.2} style={{ fontSize: 17 }}>Level {d.level}, {d.rank.title}</Txt>
        <Txt variant="numSm" tone="violet" maxFontSizeMultiplier={1.2} style={{ fontSize: 17 }}>{maxed ? 'Top level' : `${pct}% to level ${d.level + 1}`}</Txt>
      </View>
      <Bar value={maxed ? 1 : progress} color={c.violet} />
    </Words>
  );
}

// ─── 10. Badges ────────────────────────────────────────────────────────────────

/** Two rows. A short phone only has room for one. */
const BIG_ONES = 6;

function Badges(story: Story) {
  const { k, room } = useStage();
  const earned = badgesBy(story);
  // One of each name: the best one
  const best = [...earned].sort(byWorth).filter((b, i, all) => all.findIndex(x => x.name === b.name) === i).slice(0, k < SHORT ? BIG_ONES / 2 : BIG_ONES);
  return (
    <Words>
      <HugeNumber n={earned.length} width={room} maxHeight={194 * k} color={METAL.Gold[1]} metal={METAL.Gold} style={{ marginBottom: 10 * k }} />
      <Title size={96 * k}>{plural(earned.length, 'badge', 'badges')}</Title>
      <Say style={{ marginTop: 10 * k, marginBottom: 26 * k }}>Out of {story.badges.length}. {earned.length > best.length ? 'Here are the big ones.' : 'Here they are.'}</Say>
      <PlateGrid badges={best} stats={story.stats} gap={28 * k} />
    </Words>
  );
}

// ─── Switch ────────────────────────────────────────────────────────────────────

export function Slide({ kind, story, cardRef }: { kind: SlideKind; story: Story; cardRef: RefObject<ComponentRef<typeof View> | null> }) {
  const { d } = story;
  switch (kind) {
    case 'intro': return <Intro {...story} />;
    case 'showedUp': return <ShowedUp {...story} />;
    case 'volume': return <Volume {...story} />;
    case 'favorite': return d.favorite && <Favorite {...story} fav={d.favorite} />;
    case 'progress': return d.mostProgress && <Progress p={d.mostProgress} />;
    case 'prs': return <Prs {...story} />;
    case 'rhythm': return <Rhythm {...story} />;
    case 'linkup': return <LinkUps {...story} />;
    case 'level': return <Level {...story} />;
    case 'badges': return <Badges {...story} />;
    case 'summary': return <ShareCard d={d} name={story.name} cardRef={cardRef} />;
  }
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  three: { marginTop: 22, paddingTop: 18, borderTopWidth: 1, borderTopColor: palettes.dark.meterOff },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  gain: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  lift: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1 },
  week: { flexDirection: 'row', alignItems: 'flex-end', gap: 7 },
  face: {
    width: FACE, height: FACE, borderRadius: FACE / 2, alignItems: 'center', justifyContent: 'center',
    boxShadow: `0px 0px 0px 3px #000000, 0px 0px 0px 5.5px ${palettes.dark.violet}`,
  },
  linkUpFade: { backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.1) 30%, rgba(0,0,0,0.86) 60%, #000000 72%)' },
  levelNumber: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  levelFade: { backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0) 56%, rgba(0,0,0,0.55) 70%, #000000 76%)' },
  levelLine: { flexDirection: 'row', justifyContent: 'space-between', gap: PAD, marginBottom: 9 },
});
