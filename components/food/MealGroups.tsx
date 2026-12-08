/**
 * The day's log by meal (Breakfast, Lunch, Snack, Dinner). Every meal can add
 * a food (search opens with that meal chosen) or copy the meal from another day.
 */

import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { Panel, PressableScale, Txt, type IconName } from '@/components/ui';
import { makeStyles, minHit, space, spring, useTheme } from '@/theme';
import { MEAL_ICON, MEAL_ORDER, macroLine, type LoggedFood, type MealType } from './types';

const listLayout = LinearTransition.springify().duration(spring.smooth.duration).dampingRatio(1);

function EntryRow({ entry, onEdit, divider }: { entry: LoggedFood; onEdit: (e: LoggedFood) => void; divider: boolean }) {
  const { c } = useTheme();
  const s = useStyles();
  const saving = !entry.dbId;
  return (
    <PressableScale
      onPress={() => onEdit(entry)}
      disabled={saving}
      accessibilityLabel={`${entry.name}, ${entry.kcal} calories${saving ? ', saving' : ''}`}
      accessibilityHint={saving ? undefined : 'Edit or delete this entry'}
      style={[s.entry, divider && s.divider]}
    >
      <View style={s.flex}>
        <Txt variant="bodyStrong" numberOfLines={1}>{entry.name}</Txt>
        <Txt variant="sub" tone="muted" numberOfLines={1}>
          {saving ? 'Saving…' : [entry.time, macroLine(entry)].filter(Boolean).join(' · ')}
        </Txt>
      </View>
      <View style={s.kcal}>
        <Txt variant="num">{entry.kcal}</Txt>
        <Txt variant="caption" tone="muted">cal</Txt>
      </View>
      <Ionicons name="chevron-forward" size={18} color={c.textMuted} />
    </PressableScale>
  );
}

function TextAction({ icon, label, a11y, onPress }: { icon: IconName; label: string; a11y: string; onPress: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <PressableScale onPress={onPress} haptic="select" accessibilityLabel={a11y} style={s.action}>
      <Ionicons name={icon} size={20} color={c.accentFg} />
      <Txt variant="subStrong">{label}</Txt>
    </PressableScale>
  );
}

function MealGroup({ meal, entries, onEdit, onAdd, onCopy }: {
  meal: MealType; entries: LoggedFood[];
  onEdit: (e: LoggedFood) => void; onAdd: (m: MealType) => void; onCopy: (m: MealType) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const kcal = entries.reduce((a, e) => a + e.kcal, 0);
  const name = meal.toLowerCase();
  return (
    <Animated.View layout={listLayout}>
      <Panel style={s.panel}>
        <View style={s.head} accessible accessibilityRole="header" accessibilityLabel={`${meal}, ${entries.length ? `${kcal} calories` : 'nothing logged'}`}>
          <Ionicons name={MEAL_ICON[meal]} size={22} color={c.accentFg} />
          <Txt variant="bodyStrong" style={s.flex}>{meal}</Txt>
          <Txt variant="numSm" tone="muted">{entries.length ? `${kcal.toLocaleString()} cal` : '—'}</Txt>
        </View>
        {entries.map((e, i) => (
          <Animated.View key={e.key} entering={FadeIn} exiting={FadeOut} layout={listLayout}>
            <EntryRow entry={e} onEdit={onEdit} divider={i < entries.length - 1} />
          </Animated.View>
        ))}
        <View style={[s.actions, entries.length > 0 && s.actionsTop]}>
          <TextAction icon="add" label="Add food" a11y={`Add food to ${name}`} onPress={() => onAdd(meal)} />
          <TextAction icon="copy-outline" label="Copy from a day" a11y={`Copy ${name} from another day`} onPress={() => onCopy(meal)} />
        </View>
      </Panel>
    </Animated.View>
  );
}

export function MealGroups({ entries, onEdit, onAdd, onCopy }: {
  entries: LoggedFood[];
  onEdit: (e: LoggedFood) => void;
  onAdd: (m: MealType) => void;
  onCopy: (m: MealType) => void;
}) {
  const s = useStyles();
  return (
    <View style={s.list}>
      {MEAL_ORDER.map(meal => (
        <MealGroup
          key={meal}
          meal={meal}
          entries={entries.filter(e => e.meal === meal)}
          onEdit={onEdit}
          onAdd={onAdd}
          onCopy={onCopy}
        />
      ))}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  list: { gap: space.md },
  panel: { paddingVertical: space.sm },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: minHit },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.sm },
  divider: { borderBottomWidth: 1, borderBottomColor: c.line },
  kcal: { alignItems: 'flex-end' },
  actions: { flexDirection: 'row', gap: space.sm },
  actionsTop: { borderTopWidth: 1, borderTopColor: c.line },
  action: {
    flex: 1, minHeight: minHit, flexDirection: 'row', alignItems: 'center', gap: space.sm,
  },
}));
