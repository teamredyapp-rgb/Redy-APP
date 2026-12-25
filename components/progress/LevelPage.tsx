/**
 * The first screen of Progress: the body in the colours of your sets a week, the muscle
 * that got the most and the one to hit more, then your level and your streaks.
 */

import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Txt } from '@/components/ui';
import { ArtLayer, artScale, type PageArt } from '@/components/ui/ArtPage';
import { Bar, Big, ColourKey, Three } from '@/components/ui/figures';
import { TabHeader } from '@/components/ui/Screen';
import { HEAT, WEEK_KEY, type BodyLook, type MuscleCount, type weekBalance } from '@/lib/muscles';
import type { ProgressData } from '@/lib/progressData';
import { levelFromXP, rankForLevel } from '@/lib/xp';
import { layout, makeStyles, useTheme } from '@/theme';

const TOP_LEVEL = 100;
/** Where the two muscle names stand on the drawn screen, and where they end. */
const CALLS = { top: 452, end: 512 };
/** Without them the words can start sooner. */
const WORDS_TOP = 440;
const ART: Omit<PageArt, 'look'> = { width: 420, top: 58, fade: [[0, 0], [0.48, 0], [0.58, 0.72], [0.66, 1]] };
const UNLIT: BodyLook = { view: 'whole', colours: {} };
const KEY = WEEK_KEY.map(k => ({ color: HEAT[k.colour], label: k.label }));
/** The darkest violet of the body can't be read as text. */
const TO_DO = '#9C86FF';

/** The page behind everything: at least as tall as the screen, its words at the bottom. */
export function BodyPage({ look = UNLIT, height, right, calls, children }: {
  look?: BodyLook; height: number; right?: ReactNode; calls?: ReactNode; children: ReactNode;
}) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const k = artScale(useWindowDimensions().width);
  return (
    <View style={{ minHeight: height, paddingTop: (calls ? CALLS.end : WORDS_TOP) * k - insets.top, justifyContent: 'flex-end' }}>
      <ArtLayer art={{ ...ART, look }} top={-insets.top} />
      <View style={s.header}><TabHeader title="Progress" right={right} /></View>
      {!!calls && <View style={[s.calls, { top: CALLS.top * k - insets.top }]}>{calls}</View>}
      <View style={s.words}>{children}</View>
    </View>
  );
}

function Call({ muscle, color, line, right }: { muscle: MuscleCount; color: string; line: string; right?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${muscle.name}, ${muscle.sets} sets a week. ${line}`} style={right && { alignItems: 'flex-end' }}>
      <Big size={25} black color={color} maxFontSizeMultiplier={1.2}>{muscle.name}, {muscle.sets}</Big>
      <Txt variant="caption" tone="soft" maxFontSizeMultiplier={1.2} style={{ marginTop: 3 }}>{line}</Txt>
    </View>
  );
}

const days = (n: number) => (n === 1 ? 'day' : 'days');

export function LevelPage({ data, balance: { colours, most, least }, height }: {
  data: ProgressData; balance: ReturnType<typeof weekBalance>; height: number;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const { level, progress, xpIn, xpNeeded } = levelFromXP(data.totalXP);
  const maxed = level >= TOP_LEVEL;
  const { training, nutrition, recovery } = data.streaks;
  // A week in a row is a streak; before that it is on its way
  const streak = (n: number) => (n >= 7 ? c.accent : n >= 3 ? c.warn : n > 0 ? c.orange : c.textMuted);

  return (
    <BodyPage
      look={{ view: 'whole', colours }}
      height={height}
      right={
        <View style={s.key}>
          <Txt variant="caption" tone="soft" maxFontSizeMultiplier={1.2}>Sets a week</Txt>
          <ColourKey items={KEY} small gap={9} />
        </View>
      }
      calls={
        <>
          {most
            ? <Call muscle={most} color={most.step && most.step !== 'few' ? HEAT[most.step] : TO_DO} line="Your most worked" />
            : <Txt variant="caption" tone="soft">Log a workout and your muscles light up.</Txt>}
          {least && <Call muscle={least} color={TO_DO} line="Hit these more" right />}
        </>
      }
    >
      <Big size={maxed ? 88 : 100} black line={0.82} maxFontSizeMultiplier={1} numberOfLines={1} accessibilityRole="header" style={{ marginLeft: -3 }}>Level {level}</Big>
      <View style={s.rank}>
        <Txt variant="label" style={s.rankText}>{rankForLevel(level).title}</Txt>
        <Txt variant="label" tone="violet" style={s.rankText}>
          {maxed ? `${data.totalXP.toLocaleString()} XP, top level` : `${(xpNeeded - xpIn).toLocaleString()} XP to level ${level + 1}`}
        </Txt>
      </View>
      <Bar value={maxed ? 1 : progress} color={c.violet} label={maxed ? 'Top level' : `On the way to level ${level + 1}`} />
      <View style={s.streaks}>
        <Three
          items={[
            { value: training, unit: days(training), label: 'Training streak', color: streak(training) },
            { value: nutrition, unit: days(nutrition), label: 'Food streak', color: streak(nutrition) },
            { value: recovery, unit: days(recovery), label: 'Check-in streak', color: streak(recovery) },
          ]}
        />
      </View>
    </BodyPage>
  );
}

const useStyles = makeStyles(c => ({
  header: { position: 'absolute', top: 0, left: 0, right: 0 },
  key: { alignItems: 'flex-end', gap: 6 },
  calls: { position: 'absolute', left: layout.screenPad, right: layout.screenPad, flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  words: { paddingHorizontal: layout.screenPad, paddingBottom: 14 },
  rank: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 12, marginBottom: 8 },
  rankText: { fontSize: 16 },
  streaks: { marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.meterOff },
}));
