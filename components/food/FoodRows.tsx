/**
 * Rows used in the Food tab's lists: a food's thumbnail, a search result row,
 * the "Add again" row and the loading skeleton.
 */

import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
} from 'react-native-reanimated';

import { PressableScale, Txt } from '@/components/ui';
import { layout, makeStyles, minHit, radius, space, spring, useTheme } from '@/theme';
import { macroLine, macrosFor, portionText, type FoodResult, type MealType, ONE_SERVING } from './types';

const THUMB = 44;

export function FoodThumb({ uri }: { uri: string }) {
  const { c } = useTheme();
  const s = useStyles();
  const [failed, setFailed] = useState(false);
  if (!uri || failed) {
    return (
      <View style={s.thumb}>
        <Ionicons name="nutrition-outline" size={22} color={c.accentFg} />
      </View>
    );
  }
  return <Image source={{ uri }} style={s.thumb} onError={() => setFailed(true)} resizeMode="cover" accessibilityIgnoresInvertColors />;
}

/** A search result: picture, name, brand and serving, macros, calories. Opens the food. */
export function FoodResultRow({ food, onPress, divider = true }: {
  food: FoodResult; onPress: (food: FoodResult) => void; divider?: boolean;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const sub = [food.brand, food.serving].filter(Boolean).join(' · ');
  return (
    <PressableScale
      onPress={() => onPress(food)}
      accessibilityLabel={`${food.name}${food.brand ? `, ${food.brand}` : ''}. ${food.kcalPerServing} calories per serving.`}
      accessibilityHint="Opens portion and nutrition"
      style={[s.row, divider && s.divider]}
    >
      <FoodThumb uri={food.imageUrl} />
      <View style={s.body}>
        <Txt variant="bodyStrong" numberOfLines={1}>{food.name}</Txt>
        {!!sub && <Txt variant="sub" tone="muted" numberOfLines={1}>{sub}</Txt>}
        <Txt variant="caption" tone="muted" numberOfLines={1}>
          {macroLine({ protein: food.proteinPerServing, carbs: food.carbsPerServing, fat: food.fatPerServing })}
        </Txt>
      </View>
      <View style={s.kcal}>
        <Txt variant="num">{food.kcalPerServing}</Txt>
        <Txt variant="caption" tone="muted">cal</Txt>
      </View>
      <Ionicons name="chevron-forward" size={18} color={c.textMuted} />
    </PressableScale>
  );
}

/**
 * A favorite or recent food. Tapping the row opens it; the Add button logs the
 * last portion straight away.
 */
export function AddAgainRow({ food, meal, onOpen, onAdd, divider = true }: {
  food: FoodResult; meal: MealType;
  onOpen: (food: FoodResult) => void; onAdd: (food: FoodResult) => void; divider?: boolean;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const portion = food.last ?? ONE_SERVING;
  const kcal = macrosFor(food, portion).kcal;
  return (
    <PressableScale
      onPress={() => onOpen(food)}
      accessibilityLabel={`${food.name}, ${portionText(portion)}, ${kcal} calories`}
      accessibilityHint="Opens portion and nutrition"
      style={[s.row, divider && s.divider]}
    >
      <View style={s.body}>
        <Txt variant="bodyStrong" numberOfLines={1}>{food.name}</Txt>
        <Txt variant="sub" tone="muted" numberOfLines={1}>{portionText(portion)} · {kcal} cal</Txt>
      </View>
      <PressableScale
        onPress={() => onAdd(food)}
        accessibilityLabel={`Add ${food.name} again to ${meal.toLowerCase()}`}
        style={s.addBtn}
      >
        <Ionicons name="add" size={20} color={c.accentFg} />
        <Txt variant="subStrong">Add</Txt>
      </PressableScale>
    </PressableScale>
  );
}

// ─── Loading skeleton ──────────────────────────────────────────────────────────

/**
 * Placeholder rows while results load. The pulse stops under Reduce Motion and
 * whenever the tab is not on screen.
 */
export function ResultsSkeleton({ rows = 5 }: { rows?: number }) {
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
        <View key={i} style={[s.row, i < rows - 1 && s.divider]}>
          <View style={s.thumbBlock} />
          <View style={[s.body, { gap: space.sm }]}>
            <View style={[s.line, { width: '70%', height: 14 }]} />
            <View style={[s.line, { width: '45%' }]} />
          </View>
          <View style={[s.line, { width: 36, height: 18 }]} />
        </View>
      ))}
    </Animated.View>
  );
}

const useStyles = makeStyles(c => ({
  thumb: {
    width: THUMB, height: THUMB, borderRadius: radius.sm,
    backgroundColor: c.panelHi, alignItems: 'center', justifyContent: 'center',
  },
  row: {
    minHeight: layout.row, flexDirection: 'row', alignItems: 'center', gap: space.md,
    paddingVertical: space.sm + 2,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: c.line },
  body: { flex: 1, gap: 1 },
  kcal: { alignItems: 'flex-end' },
  addBtn: {
    minHeight: minHit, minWidth: minHit + space.xl, paddingHorizontal: space.md,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs,
    borderRadius: radius.pill, borderWidth: 1, borderColor: c.border,
  },
  thumbBlock: { width: THUMB, height: THUMB, borderRadius: radius.sm, backgroundColor: c.panelHi },
  line: { height: 10, borderRadius: 5, backgroundColor: c.panelHi },
}));
