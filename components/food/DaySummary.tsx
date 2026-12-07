/**
 * The day's calories and macros against the person's targets. Calories are
 * shown once, as a number and a segmented meter that fills to the real share.
 */

import { View } from 'react-native';

import { Meter, Panel, SectionLabel, Txt } from '@/components/ui';
import type { NutritionTargets } from '@/lib/nutritionTargets';
import { makeStyles, space } from '@/theme';
import type { Macros } from './types';

const MACROS = [
  { key: 'protein', label: 'Protein' },
  { key: 'carbs', label: 'Carbs' },
  { key: 'fat', label: 'Fat' },
] as const;

const ratio = (value: number, target: number) => (target > 0 ? value / target : 0);

export function DaySummary({ totals, targets, isToday }: {
  totals: Macros; targets: NutritionTargets; isToday: boolean;
}) {
  const s = useStyles();
  const fresh = totals.kcal === 0;
  const left = targets.kcal - totals.kcal;

  if (fresh) {
    return (
      <Panel>
        <SectionLabel>Calories</SectionLabel>
        <View style={s.headline}>
          <Txt variant="numXl">{targets.kcal.toLocaleString()}</Txt>
          <Txt variant="sub" tone="muted">cal to go {isToday ? 'today' : 'this day'}</Txt>
        </View>
        <Meter value={0} segments={20} label="Calories toward your target" />
        <Txt variant="sub" tone="muted" style={s.freshTargets}>
          Targets: protein {targets.protein} g, carbs {targets.carbs} g, fat {targets.fat} g
        </Txt>
      </Panel>
    );
  }

  return (
    <Panel>
      <SectionLabel>Calories</SectionLabel>
      <View style={s.headline}>
        <View
          style={s.flex}
          accessible
          accessibilityLabel={`${totals.kcal} of ${targets.kcal} calories`}
        >
          <Txt variant="numXl" numberOfLines={1}>
            {totals.kcal.toLocaleString()}
            <Txt variant="numSm" tone="muted">  / {targets.kcal.toLocaleString()} cal</Txt>
          </Txt>
        </View>
        <View style={s.left} accessible accessibilityLabel={left >= 0 ? `${left} calories left` : `${-left} calories over`}>
          <Txt variant="numLg" tone={left >= 0 ? 'text' : 'warn'}>{Math.abs(left).toLocaleString()}</Txt>
          <Txt variant="caption" tone={left >= 0 ? 'muted' : 'warn'}>{left >= 0 ? 'left' : 'over'}</Txt>
        </View>
      </View>
      <Meter value={ratio(totals.kcal, targets.kcal)} segments={20} label="Calories toward your target" />

      <View style={s.macros}>
        {MACROS.map(m => (
          <View
            key={m.key}
            style={s.macro}
            accessible
            accessibilityLabel={`${m.label}: ${totals[m.key]} of ${targets[m.key]} grams`}
          >
            <Txt variant="caption" tone="muted">{m.label}</Txt>
            <Txt variant="num" numberOfLines={1}>
              {totals[m.key]}<Txt variant="caption" tone="muted"> / {targets[m.key]} g</Txt>
            </Txt>
            <Meter value={ratio(totals[m.key], targets[m.key])} segments={6} height={4} />
          </View>
        ))}
      </View>
    </Panel>
  );
}

const useStyles = makeStyles(() => ({
  headline: {
    flexDirection: 'row', alignItems: 'flex-end', gap: space.md,
    marginTop: space.xs, marginBottom: space.md,
  },
  flex: { flex: 1 },
  left: { alignItems: 'flex-end' },
  freshTargets: { marginTop: space.md },
  macros: { flexDirection: 'row', gap: space.lg, marginTop: space.lg },
  macro: { flex: 1, gap: space.xs },
}));
