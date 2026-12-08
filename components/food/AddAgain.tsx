/**
 * Favorites and recent foods with a one-tap "Add" that repeats the last
 * portion. Shown on the Food screen itself and while search is empty.
 */

import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { Panel, SectionLabel, Txt } from '@/components/ui';
import { makeStyles, space, spring, useTheme } from '@/theme';
import { AddAgainRow } from './FoodRows';
import type { FoodResult, MealType } from './types';

const listLayout = LinearTransition.springify().duration(spring.smooth.duration).dampingRatio(1);

function Group({ title, icon, items, meal, onOpen, onAdd }: {
  title: string; icon: 'star-outline' | 'time-outline'; items: FoodResult[]; meal: MealType;
  onOpen: (f: FoodResult) => void; onAdd: (f: FoodResult) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View>
      <View style={s.groupHead}>
        <Ionicons name={icon} size={18} color={c.textMuted} />
        <Txt variant="subStrong" tone="muted">{title}</Txt>
      </View>
      {items.map((f, i) => (
        <Animated.View key={f.id} entering={FadeIn} exiting={FadeOut} layout={listLayout}>
          <AddAgainRow food={f} meal={meal} onOpen={onOpen} onAdd={onAdd} divider={i < items.length - 1} />
        </Animated.View>
      ))}
    </View>
  );
}

export function AddAgain({
  favorites, recents, meal, onOpen, onAdd, favoritesMax, recentsMax,
}: {
  favorites: FoodResult[];
  recents: FoodResult[];
  /** The meal a one-tap add goes to. */
  meal: MealType;
  onOpen: (f: FoodResult) => void;
  onAdd: (f: FoodResult) => void;
  favoritesMax?: number;
  recentsMax?: number;
}) {
  const s = useStyles();
  const favIds = new Set(favorites.map(f => f.id));
  // A recent food carries its last portion; favorites pick it up from there
  const lastById = new Map(recents.map(r => [r.id, r.last]));
  const favs = favorites
    .slice(0, favoritesMax ?? favorites.length)
    .map(f => ({ ...f, last: lastById.get(f.id) ?? f.last }));
  const recent = recents.filter(r => !favIds.has(r.id)).slice(0, recentsMax ?? recents.length);
  if (!favs.length && !recent.length) return null;

  return (
    <View>
      <SectionLabel>Add again</SectionLabel>
      <Txt variant="sub" tone="muted" style={s.hint}>
        Add logs your last portion to {meal.toLowerCase()}. Tap a food to change it first.
      </Txt>
      <Panel style={s.panel}>
        {favs.length > 0 && (
          <Group title="Favorites" icon="star-outline" items={favs} meal={meal} onOpen={onOpen} onAdd={onAdd} />
        )}
        {favs.length > 0 && recent.length > 0 && <View style={s.split} />}
        {recent.length > 0 && (
          <Group title="Recent" icon="time-outline" items={recent} meal={meal} onOpen={onOpen} onAdd={onAdd} />
        )}
      </Panel>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  hint: { marginTop: space.xs, marginBottom: space.md },
  panel: { paddingVertical: space.sm },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  split: { height: 1, backgroundColor: c.line, marginVertical: space.sm },
}));
