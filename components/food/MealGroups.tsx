/**
 * The day's food by meal. The plus on a meal opens search with that meal chosen; a meal
 * with nothing in it can be copied from another day.
 */

import { View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { IconButton, Txt } from '@/components/ui';
import { Big, Row, RowIcon } from '@/components/ui/figures';
import { layout, spring } from '@/theme';
import { Cal } from './FoodRows';
import { MacroLetters, Split } from './Macros';
import { MEAL_ORDER, totalsOf, type LoggedFood, type MealType } from './types';

const listLayout = LinearTransition.springify().duration(spring.smooth.duration).dampingRatio(1);

function EntryRow({ entry, first, onEdit }: { entry: LoggedFood; first: boolean; onEdit: (e: LoggedFood) => void }) {
  const saving = !entry.dbId;
  return (
    <Row
      first={first}
      minHeight={58}
      title={entry.name}
      sub={saving ? 'Saving…' : <MacroLetters of={entry} />}
      right={<Cal value={entry.kcal} />}
      whole
      disabled={saving}
      onPress={() => onEdit(entry)}
      accessibilityLabel={`${entry.name}, ${entry.kcal} calories${saving ? ', saving' : ''}`}
      accessibilityHint={saving ? undefined : 'Change or delete it'}
    />
  );
}

/** Takes a meal over from another day. */
export function CopyRow({ meal, onCopy }: { meal: MealType; onCopy: (m: MealType) => void }) {
  return (
    <Row
      first
      lead={<RowIcon name="copy-outline" />}
      title="Copy from another day"
      onPress={() => onCopy(meal)}
      chevron
      minHeight={layout.buttonMd}
      accessibilityLabel={`Copy ${meal.toLowerCase()} from another day`}
    />
  );
}

export function MealGroups({ entries, onEdit, onAdd, onCopy }: {
  entries: LoggedFood[];
  onEdit: (e: LoggedFood) => void;
  onAdd: (m: MealType) => void;
  onCopy: (m: MealType) => void;
}) {
  return (
    <View style={{ marginTop: 22 }}>
      {MEAL_ORDER.map(meal => {
        const foods = entries.filter(e => e.meal === meal);
        const total = totalsOf(foods);
        return (
          <Animated.View key={meal} layout={listLayout} style={{ paddingBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 4, paddingBottom: 6 }}>
              <View
                accessible
                accessibilityRole="header"
                accessibilityLabel={`${meal}, ${foods.length ? `${total.kcal} calories` : 'nothing logged'}`}
                style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexShrink: 1 }}
              >
                <Big size={30}>{meal}</Big>
                {foods.length > 0 && <Txt variant="numSm" tone="muted">{total.kcal.toLocaleString()} cal</Txt>}
              </View>
              <IconButton icon="add" label={`Add food to ${meal.toLowerCase()}`} haptic="select" onPress={() => onAdd(meal)} />
            </View>
            {foods.length > 0 ? (
              <>
                <View style={{ marginBottom: 7 }}><Split of={total} height={7} /></View>
                {foods.map((e, i) => (
                  <Animated.View key={e.key} entering={FadeIn} exiting={FadeOut} layout={listLayout}>
                    <EntryRow entry={e} first={i === 0} onEdit={onEdit} />
                  </Animated.View>
                ))}
              </>
            ) : <CopyRow meal={meal} onCopy={onCopy} />}
          </Animated.View>
        );
      })}
    </View>
  );
}
