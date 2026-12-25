/**
 * The rows food is listed in: one you can log again with a tap, a search result, and
 * the placeholders while a search runs.
 */

import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
} from 'react-native-reanimated';

import { IconButton, Txt } from '@/components/ui';
import { Big, Row } from '@/components/ui/figures';
import { makeStyles, spring } from '@/theme';
import { Split } from './Macros';
import { macrosFor, portionText, type FoodResult, type MealType, ONE_SERVING } from './types';

const SPLIT_WIDTH = 96;

/** Calories at the end of a row. */
export function Cal({ value }: { value: number }) {
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <Big size={26} line={0.95} numberOfLines={1}>{value.toLocaleString()}</Big>
      <Txt variant="caption" tone="muted">cal</Txt>
    </View>
  );
}

function Under({ text, food }: { text: string; food: ReturnType<typeof macrosFor> }) {
  return (
    <>
      <Txt variant="sub" tone="muted" numberOfLines={1} style={{ marginTop: 1 }}>{text}</Txt>
      <View style={{ marginTop: 7 }}><Split of={food} width={SPLIT_WIDTH} /></View>
    </>
  );
}

/** A food you have had before. The row opens it; the plus logs the last portion straight away. */
export function AgainRow({ food, meal, first, onOpen, onAdd }: {
  food: FoodResult; meal: MealType; first: boolean;
  onOpen: (food: FoodResult) => void; onAdd: (food: FoodResult) => void;
}) {
  const portion = food.last ?? ONE_SERVING;
  const m = macrosFor(food, portion);
  return (
    <Row
      first={first}
      title={food.name}
      sub={<Under text={`${portionText(portion)}, ${m.kcal.toLocaleString()} cal`} food={m} />}
      onPress={() => onOpen(food)}
      accessibilityLabel={`${food.name}, ${portionText(portion)}, ${m.kcal} calories`}
      accessibilityHint="Opens portion and nutrition"
      right={<IconButton icon="add" label={`Add ${food.name} again to ${meal.toLowerCase()}`} onPress={() => onAdd(food)} />}
    />
  );
}

/** A search result: brand and portion, and when you last had it. Opens the food. */
export function ResultRow({ food, first, eaten, onOpen }: {
  food: FoodResult; first: boolean;
  /** "you had it Friday" */
  eaten?: string;
  onOpen: (food: FoodResult) => void;
}) {
  const portion = food.last ?? ONE_SERVING;
  const m = macrosFor(food, portion);
  const size = food.last ? portionText(food.last) : food.serving;
  return (
    <Row
      first={first}
      minHeight={66}
      title={food.name}
      sub={<Under text={[food.brand, size, eaten].filter(Boolean).join(', ')} food={m} />}
      onPress={() => onOpen(food)}
      chevron
      right={<Cal value={m.kcal} />}
      accessibilityLabel={`${[food.name, food.brand, size, eaten].filter(Boolean).join(', ')}. ${m.kcal} calories.`}
      accessibilityHint="Opens portion and nutrition"
    />
  );
}

/**
 * Placeholder rows while results load. The pulse stops under Reduce Motion and
 * whenever the tab is not on screen.
 */
export function ResultsSkeleton({ rows = 6 }: { rows?: number }) {
  const s = useStyles();
  const reduceMotion = useReducedMotion();
  const focused = useIsFocused();
  const pulse = useSharedValue(0.55);
  const looping = focused && !reduceMotion;

  useEffect(() => {
    if (!looping) {
      cancelAnimation(pulse);
      pulse.set(0.55);
      return;
    }
    pulse.set(withRepeat(withSpring(1, { ...spring.smooth, duration: 700 }), -1, true));
    return () => cancelAnimation(pulse);
  }, [looping, pulse]);

  const anim = useAnimatedStyle(() => ({ opacity: pulse.get() }));

  return (
    <Animated.View style={anim} accessible accessibilityRole="progressbar" accessibilityLabel="Searching">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[s.row, i > 0 && s.line]}>
          <View style={{ flex: 1, gap: 8 }}>
            <View style={[s.block, { width: '64%', height: 14 }]} />
            <View style={[s.block, { width: '40%' }]} />
            <View style={[s.block, { width: SPLIT_WIDTH, height: 5 }]} />
          </View>
          <View style={[s.block, { width: 40, height: 22 }]} />
        </View>
      ))}
    </Animated.View>
  );
}

const useStyles = makeStyles(c => ({
  row: { minHeight: 69, flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { borderTopWidth: 1, borderTopColor: c.line },
  block: { height: 10, borderRadius: 5, backgroundColor: c.panelHi },
}));
