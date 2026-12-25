/**
 * Protein, carbs and fat. Each has one colour everywhere in the app: violet, blue and orange.
 */

import { Text, View } from 'react-native';

import { Txt } from '@/components/ui';
import { Bar, Big, Unit } from '@/components/ui/figures';
import type { NutritionTargets } from '@/lib/nutritionTargets';
import { font, useTheme, type Palette } from '@/theme';
import type { Macros } from './types';

type Grams = Pick<Macros, 'protein' | 'carbs' | 'fat'>;

export const macroList = (c: Palette) => [
  { key: 'protein', label: 'Protein', letter: 'P', kcal: 4, color: c.violet },
  { key: 'carbs', label: 'Carbs', letter: 'C', kcal: 4, color: c.sky },
  { key: 'fat', label: 'Fat', letter: 'F', kcal: 9, color: c.orange },
] as const;

/** The key to the colours, next to a list's name. */
export function MacroKey() {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {macroList(c).map(m => (
        <View key={m.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: m.color }} />
          <Txt variant="caption" tone="muted">{m.label}</Txt>
        </View>
      ))}
    </View>
  );
}

/** What a food's calories are made of, as one bar in three colours. Nothing is drawn for a food without macros. */
export function Split({ of, width, height = 5 }: { of: Grams; width?: number; height?: number }) {
  const { c } = useTheme();
  const parts = macroList(c).filter(m => of[m.key] > 0);
  if (!parts.length) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 2, width, height, borderRadius: 3, overflow: 'hidden' }}>
      {parts.map(m => <View key={m.key} style={{ flex: of[m.key] * m.kcal, backgroundColor: m.color }} />)}
    </View>
  );
}

/** "P 11 C 56 F 11", in whole grams. */
export function MacroLetters({ of }: { of: Grams }) {
  const { c } = useTheme();
  return (
    <Txt variant="sub" tone="muted" numberOfLines={1} style={{ marginTop: 1 }}>
      {macroList(c).map((m, i) => (
        <Text key={m.key}>{i > 0 && '\u2002'}<Text style={{ fontFamily: font.bold, color: m.color }}>{m.letter}</Text> {Math.round(of[m.key])}</Text>
      ))}
    </Txt>
  );
}

/** The day's three macros next to their targets, each with its bar. */
export function MacroBars({ food, targets }: { food: Grams | null; targets: NutritionTargets }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row' }}>
      {macroList(c).map((m, i) => {
        const grams = food ? Math.round(food[m.key]) : null;
        const target = targets[m.key];
        return (
          <View
            key={m.key}
            accessible
            accessibilityLabel={`${m.label}: ${grams ?? 'not loaded'} of ${target} grams`}
            style={[{ flexGrow: 1, paddingRight: 10 }, i > 0 && { borderLeftWidth: 1, borderLeftColor: c.meterOff, paddingLeft: 14 }]}
          >
            <Big size={34} numberOfLines={1}>{grams ?? '–'}<Unit>/{target} g</Unit></Big>
            <View style={{ marginTop: 7 }}><Bar height={7} value={target > 0 ? (grams ?? 0) / target : 0} color={m.color} /></View>
            <Txt variant="numSm" tone="muted" style={{ marginTop: 5 }}>{m.label}</Txt>
          </View>
        );
      })}
    </View>
  );
}
