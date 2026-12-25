/**
 * Trends on the Progress screen: pick a range, then see body weight as a line and
 * how your days averaged out against your targets.
 */

import { Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button, Txt } from '@/components/ui';
import { Bar, Big, SectionTitle, Unit, statusColor } from '@/components/ui/figures';
import { Segmented } from '@/components/ui/Segmented';
import type { Range } from '@/lib/progressData';
import { font, makeStyles, space, spring, useTheme } from '@/theme';
import { WeightChart } from './WeightChart';

const RANGES: readonly Range[] = ['Week', 'Month', '3M', 'Year'];
const WHEN: Record<Range, string> = { Week: 'this week', Month: 'this month', '3M': 'in 3 months', Year: 'this year' };
const WORKOUT_TARGET = 4;
const RECOVERY_TARGET = 7;

const fadeIn = FadeIn.springify().duration(spring.smooth.duration).dampingRatio(1);
/** 176, but 174.1. */
const short = (n: number) => String(Math.round(n * 10) / 10);

// ─── Body weight ───────────────────────────────────────────────────────────────

export interface WeightTrend {
  series: { label: string; value: number }[];
  current: number | null;
  goal: number | null;
  unit: string;
}

function BodyWeight({ weight: { series, current, goal, unit }, range, onLogWeight }: { weight: WeightTrend; range: Range; onLogWeight: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  const change = series.length > 1 ? Math.round((series[series.length - 1].value - series[0].value) * 10) / 10 : null;
  // Lime for a step towards the goal. Without a goal there is no wrong way
  const away = change !== null && goal !== null && current !== null && Math.abs(goal - current) > Math.abs(goal - (current - change));
  return (
    <View>
      {current !== null && (
        <View style={s.now}>
          <Big size={72} black>{short(current)}</Big>
          <Text maxFontSizeMultiplier={1.3} style={s.change}>
            {unit}
            {change === null ? ' now' : change === 0 ? `, the same ${WHEN[range]}` : (
              <>, <Text style={{ fontFamily: font.bold, color: away ? c.orange : c.accent }}>{change > 0 ? 'up' : 'down'} {short(Math.abs(change))}</Text> {WHEN[range]}</>
            )}
          </Text>
        </View>
      )}
      {series.length > 0 ? <WeightChart data={series} goal={goal} unit={unit} /> : (
        <View style={s.empty}>
          <Txt variant="bodyStrong">No weigh-ins {WHEN[range]}</Txt>
          <Txt variant="sub" tone="muted">Add your weight and the line starts here.</Txt>
          <Button label="Add weight" icon="add" variant="secondary" size="md" onPress={onLogWeight} style={s.emptyBtn} />
        </View>
      )}
    </View>
  );
}

// ─── Averages ──────────────────────────────────────────────────────────────────

function Average({ title, value, unit, share, note, first }: {
  title: string; value: string; unit: string; share: number; note: string; first?: boolean;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={[s.average, !first && s.divider]}>
      <View style={s.averageHead}>
        <Txt variant="bodyStrong">{title}</Txt>
        <Big size={40} black line={0.85} color={share > 0 ? statusColor(c, share > 1 ? 1 : share) : c.textMuted} numberOfLines={1}>{value}<Unit>{unit}</Unit></Big>
      </View>
      <View style={s.averageBar}><Bar value={share} label={`${title} against your target`} /></View>
      <Txt variant="sub" tone="soft">{note}</Txt>
    </View>
  );
}

export interface PillarAverages { recovery: number | null; calories: number | null; workouts: number }

const recoveryNote = (n: number | null) =>
  n === null ? 'No check-ins yet'
  : n >= RECOVERY_TARGET ? `On target, you aim for ${RECOVERY_TARGET}`
  : n >= RECOVERY_TARGET - 1 ? `Just under your target of ${RECOVERY_TARGET}` : `Under your target of ${RECOVERY_TARGET}`;

function foodNote(n: number | null, target: number) {
  if (n === null) return 'No meals logged yet';
  const pct = Math.round((n / target) * 100);
  const word = pct > 105 ? 'Over, ' : pct >= 95 ? 'On target, ' : pct >= 80 ? 'Almost there, ' : '';
  return `${word}${pct}% of your ${target.toLocaleString()} a day`;
}

const workoutNote = (n: number) =>
  n >= WORKOUT_TARGET ? `On target, you aim for ${WORKOUT_TARGET}`
  : n >= WORKOUT_TARGET * 0.8 ? `Almost there, your target is ${WORKOUT_TARGET}` : `Your target is ${WORKOUT_TARGET}`;

function Averages({ averages: { recovery, calories, workouts }, kcalTarget, range }: { averages: PillarAverages; kcalTarget: number; range: Range }) {
  const s = useStyles();
  const when = WHEN[range];
  return (
    <View>
      <SectionTitle note={range === '3M' ? '3 months' : when[0].toUpperCase() + when.slice(1)}>Your averages</SectionTitle>
      {recovery === null && calories === null && workouts === 0 ? (
        <View style={s.empty}>
          <Txt variant="bodyStrong">Nothing logged {when}</Txt>
          <Txt variant="sub" tone="muted">Your workouts, meals and check-ins are averaged here.</Txt>
        </View>
      ) : (
        <>
          <Average first title="Recovery" value={recovery === null ? '–' : recovery.toFixed(1)} unit="of 10" share={(recovery ?? 0) / 10} note={recoveryNote(recovery)} />
          <Average title="Food" value={calories === null ? '–' : calories.toLocaleString()} unit="cal" share={(calories ?? 0) / kcalTarget} note={foodNote(calories, kcalTarget)} />
          <Average title="Workouts" value={short(workouts)} unit="a week" share={Math.min(workouts / WORKOUT_TARGET, 1)} note={workoutNote(workouts)} />
        </>
      )}
    </View>
  );
}

// ─── Section ───────────────────────────────────────────────────────────────────

export function TrendsSection({ range, onRange, weight, averages, kcalTarget, onLogWeight }: {
  range: Range;
  onRange: (r: Range) => void;
  weight: WeightTrend;
  averages: PillarAverages;
  kcalTarget: number;
  onLogWeight: () => void;
}) {
  return (
    <View>
      <SectionTitle>Trends</SectionTitle>
      <Segmented options={RANGES} value={range} onChange={onRange} label="Time range for trends" labels={{ '3M': '3 months' }} />
      <Animated.View key={range} entering={fadeIn}>
        <BodyWeight weight={weight} range={range} onLogWeight={onLogWeight} />
        <Averages averages={averages} kcalTarget={kcalTarget} range={range} />
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  now: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.sm, marginTop: 20, marginBottom: 6 },
  change: { fontFamily: font.semibold, fontSize: 17, lineHeight: 23, color: c.textSoft },
  empty: { gap: space.xs, paddingVertical: space.md },
  emptyBtn: { alignSelf: 'flex-start', marginTop: space.md },

  average: { paddingTop: 8, paddingBottom: 8 },
  divider: { borderTopWidth: 1, borderTopColor: c.line },
  averageHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md },
  averageBar: { marginTop: 9, marginBottom: 8 },
}));
