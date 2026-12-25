/** The day in one number: calories eaten against the target, then protein, carbs and fat. */

import { useWindowDimensions, View } from 'react-native';

import { Txt } from '@/components/ui';
import { Bar, Big } from '@/components/ui/figures';
import { fitNumber } from '@/lib/bigNumber';
import type { NutritionTargets } from '@/lib/nutritionTargets';
import { layout, useTheme } from '@/theme';
import { MacroBars } from './Macros';
import type { Macros } from './types';

const NUMBER = 112;
const SIDE = 30;
const GAP = 12;

/** Without `totals` the day is still loading: the same page with a dash in place of the number. */
export function DaySummary({ totals, targets }: { totals: Macros | null; targets: NutritionTargets }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const eaten = totals ? totals.kcal.toLocaleString() : '–';
  const over = totals ? totals.kcal - targets.kcal : 0;
  const side = totals ? `${Math.abs(over).toLocaleString()} ${over > 0 ? 'over' : 'left'}` : '';
  const target = `of ${targets.kcal.toLocaleString()} cal`;
  // The words on the right keep their size; the number takes the rest of the line
  const sideWidth = Math.max(side.length * SIDE * 0.41, target.length * 7);
  const size = fitNumber(eaten, width - layout.screenPad * 2 - sideWidth - GAP, NUMBER);

  return (
    <View style={{ paddingTop: 24 }}>
      <View
        accessible
        accessibilityLabel={totals ? `${eaten} ${target.replace(' cal', ' calories')}, ${side}` : 'Loading calories'}
        style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', minHeight: NUMBER * 0.8 }}
      >
        <Big size={size} black line={0.8} maxFontSizeMultiplier={1} style={{ marginLeft: -3 }}>{eaten}</Big>
        <View style={{ alignItems: 'flex-end', paddingBottom: 2 }}>
          {!!side && <Big size={SIDE} color={over > 0 ? c.danger : c.text} numberOfLines={1} maxFontSizeMultiplier={1.1}>{side}</Big>}
          <Txt variant="numSm" tone="muted" maxFontSizeMultiplier={1.2}>{target}</Txt>
        </View>
      </View>
      <View style={{ marginVertical: 16 }}><Bar value={totals ? totals.kcal / targets.kcal : 0} label="Calories toward your target" /></View>
      <MacroBars food={totals} targets={targets} />
    </View>
  );
}
