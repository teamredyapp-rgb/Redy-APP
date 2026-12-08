/**
 * Trends on the Progress screen: the range switch and the two blocks it
 * drives (body weight, pillar averages).
 */

import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button, Meter, Panel, SectionLabel, Txt } from '@/components/ui';
import type { Range } from '@/lib/progressData';
import { makeStyles, space, spring } from '@/theme';
import { RangeSwitch } from './RangeSwitch';
import { WeightChart } from './WeightChart';

export const RANGES: readonly Range[] = ['Week', 'Month', '3M', 'Year'];
const WORKOUT_TARGET = 4;
const RECOVERY_TARGET = 7;

const fadeIn = FadeIn.springify().duration(spring.smooth.duration).dampingRatio(1);

// ─── Body weight ───────────────────────────────────────────────────────────────

function Stat({ label, value, unit, hint }: { label: string; value: string | null; unit?: string; hint?: string }) {
  const s = useStyles();
  return (
    <View style={s.stat}>
      <Txt variant="sub" tone="muted">{label}</Txt>
      {value !== null ? (
        <Txt variant="numLg" numberOfLines={1}>
          {value}
          {unit ? <Txt variant="caption" tone="muted"> {unit}</Txt> : null}
        </Txt>
      ) : (
        <Txt variant="body" tone="muted" style={s.statEmpty}>{hint}</Txt>
      )}
    </View>
  );
}

function BodyWeight({ series, current, goal, onLogWeight }: {
  series: { label: string; value: number }[];
  current: number | null;
  goal: number | null;
  onLogWeight: () => void;
}) {
  const s = useStyles();
  const diff = current !== null && goal !== null ? current - goal : null;
  const toGoLabel = diff === null || Math.abs(diff) < 0.05 ? 'To go' : diff > 0 ? 'To lose' : 'To gain';

  return (
    <Panel>
      <SectionLabel style={s.panelLabel}>Body weight</SectionLabel>
      {current !== null && (
        <View style={s.statRow}>
          <Stat label="Now" value={current.toFixed(1)} unit="lb" />
          <Stat label="Goal" value={goal !== null ? goal.toFixed(1) : null} unit="lb" hint="Not set" />
          <Stat label={toGoLabel} value={diff !== null ? Math.abs(diff).toFixed(1) : null} unit="lb" hint="No goal" />
        </View>
      )}
      {series.length > 0 ? (
        <WeightChart data={series} goal={goal} />
      ) : (
        <View style={s.empty}>
          <Txt variant="bodyStrong">No weigh-ins in this range yet</Txt>
          <Txt variant="sub" tone="muted">Log your weight and your trend shows up here.</Txt>
          <Button label="Log weight" icon="add" variant="secondary" size="md" onPress={onLogWeight} style={s.emptyBtn} />
        </View>
      )}
    </Panel>
  );
}

// ─── Pillar averages ───────────────────────────────────────────────────────────

function AverageRow({ title, value, meter, note, divider }: {
  title: string; value: string; meter: number | null; note: string; divider: boolean;
}) {
  const s = useStyles();
  return (
    <View style={[s.avgRow, divider && s.avgDivider]}>
      <View style={s.avgHead}>
        <Txt variant="bodyStrong">{title}</Txt>
        <Txt variant="num" tone={meter === null ? 'muted' : 'text'}>{value}</Txt>
      </View>
      {meter !== null && <Meter value={meter} label={`${title} against target`} />}
      <Txt variant="caption" tone="muted">{note}</Txt>
    </View>
  );
}

function Averages({ recovery, calories, workouts, kcalTarget }: {
  recovery: number | null; calories: number | null; workouts: number; kcalTarget: number;
}) {
  const s = useStyles();
  const nothing = recovery === null && calories === null && workouts === 0;
  return (
    <Panel>
      <SectionLabel style={s.panelLabel}>Averages</SectionLabel>
      {nothing ? (
        <View style={s.emptyAvg}>
          <Txt variant="bodyStrong">Nothing logged in this range yet</Txt>
          <Txt variant="sub" tone="muted">Workouts, meals and check-ins you log are averaged here.</Txt>
        </View>
      ) : (
        <>
          <AverageRow
            title="Recovery"
            value={recovery !== null ? `${recovery.toFixed(1)} / 10` : '—'}
            meter={recovery !== null ? recovery / 10 : null}
            note={recovery === null ? 'No check-ins in this range'
              : recovery >= RECOVERY_TARGET ? `At or above the target of ${RECOVERY_TARGET}`
              : `Below the target of ${RECOVERY_TARGET}`}
            divider={false}
          />
          <AverageRow
            title="Calories"
            value={calories !== null ? `${calories.toLocaleString()} kcal` : '—'}
            meter={calories !== null ? Math.min(calories / kcalTarget, 1) : null}
            note={calories === null ? 'No meals logged in this range'
              : `${Math.round((calories / kcalTarget) * 100)}% of your ${kcalTarget.toLocaleString()} kcal daily target`}
            divider
          />
          <AverageRow
            title="Workouts"
            value={`${workouts} a week`}
            meter={workouts > 0 ? Math.min(workouts / WORKOUT_TARGET, 1) : null}
            note={workouts === 0 ? 'No workouts in this range'
              : workouts >= WORKOUT_TARGET ? `On track for ${WORKOUT_TARGET} a week`
              : `Target is ${WORKOUT_TARGET} a week`}
            divider
          />
        </>
      )}
    </Panel>
  );
}

// ─── Section ───────────────────────────────────────────────────────────────────

export function TrendsSection({ range, onRange, weight, averages, kcalTarget, onLogWeight }: {
  range: Range;
  onRange: (r: Range) => void;
  weight: { series: { label: string; value: number }[]; current: number | null; goal: number | null };
  averages: { recovery: number | null; calories: number | null; workouts: number };
  kcalTarget: number;
  onLogWeight: () => void;
}) {
  const s = useStyles();
  return (
    <View>
      <SectionLabel style={s.sectionLabel}>Trends</SectionLabel>
      <RangeSwitch options={RANGES} value={range} onChange={onRange} label="Time range for trends" />
      <Animated.View key={range} entering={fadeIn} style={s.blocks}>
        <BodyWeight {...weight} onLogWeight={onLogWeight} />
        <Averages {...averages} kcalTarget={kcalTarget} />
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  sectionLabel: { marginBottom: space.md },
  blocks: { gap: space.md, marginTop: space.md },
  panelLabel: { marginBottom: space.md },

  statRow: { flexDirection: 'row', gap: space.md, marginBottom: space.lg },
  stat: { flex: 1, gap: 2 },
  statEmpty: { marginTop: 3 },

  empty: { gap: space.xs, paddingVertical: space.sm },
  emptyBtn: { alignSelf: 'flex-start', marginTop: space.md },

  avgRow: { gap: space.sm, paddingVertical: space.md },
  avgDivider: { borderTopWidth: 1, borderTopColor: c.line },
  avgHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md },
  emptyAvg: { gap: space.xs, paddingVertical: space.sm },
}));
