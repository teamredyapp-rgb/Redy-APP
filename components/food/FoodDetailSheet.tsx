/**
 * One food before it is logged: portion (minus / number / plus and a unit),
 * the nutrition for that portion, the meal, and "Add to <meal>" in the footer.
 * Photo results are labelled as an AI estimate to check here first.
 */

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { DONE_BAR_ID } from '@/components/KeyboardDoneBar';
import { Button, IconButton, PressableScale, SectionLabel, Txt } from '@/components/ui';
import { Chip, ChipWrap } from '@/components/ui/forms';
import { Segmented } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { font, makeStyles, minHit, radius, space, useTheme } from '@/theme';
import { FoodThumb } from './FoodRows';
import {
  FOOD_UNITS,
  MEAL_ORDER,
  ONE_SERVING,
  UNIT_DEFAULT,
  UNIT_LABEL,
  UNIT_STEP,
  macrosFor,
  portionGrams,
  type FoodResult,
  type FoodUnit,
  type MealType,
  type Portion,
} from './types';

const CONFIDENCE: Record<'high' | 'medium' | 'low', string> = {
  high: 'fairly sure', medium: 'not fully sure', low: 'unsure',
};

function StepButton({ icon, label, onPress, disabled }: {
  icon: 'add' | 'remove'; label: string; onPress: () => void; disabled?: boolean;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <PressableScale onPress={onPress} disabled={disabled} accessibilityLabel={label} style={[s.step, disabled && s.stepOff]}>
      <Ionicons name={icon} size={22} color={c.text} />
    </PressableScale>
  );
}

export function FoodDetailSheet({
  food, visible, initialMeal, dayNote, guest, isFavorite, onToggleFavorite, onAdd, onClose,
}: {
  food: FoodResult | null;
  visible: boolean;
  initialMeal: MealType;
  /** Set when logging to a day other than today. */
  dayNote?: string;
  guest: boolean;
  isFavorite: boolean;
  onToggleFavorite: (f: FoodResult) => void;
  onAdd: (f: FoodResult, portion: Portion, meal: MealType) => void;
  onClose: () => void;
}) {
  const s = useStyles();
  const { c } = useTheme();
  const [portion, setPortion] = useState<Portion>(ONE_SERVING);
  const [amountText, setAmountText] = useState('1');
  const [meal, setMeal] = useState<MealType>(initialMeal);

  // Start from the food's last portion (or one serving) each time the sheet opens
  const [openFor, setOpenFor] = useState<FoodResult | null>(null);
  if (visible && food && food !== openFor) {
    const start = food.last ?? ONE_SERVING;
    setOpenFor(food);
    setPortion(start);
    setAmountText(String(start.amount));
    setMeal(initialMeal);
  }
  if (!visible && openFor) setOpenFor(null);

  if (!food) return null;

  const m = macrosFor(food, portion);
  const grams = Math.round(portionGrams(food, portion));
  const step = UNIT_STEP[portion.unit];
  const canLower = portion.amount > step;

  const setAmount = (n: number) => {
    const next = Math.round(n * 1000) / 1000;
    setPortion(p => ({ ...p, amount: next }));
    setAmountText(String(next));
  };
  const onType = (t: string) => {
    setAmountText(t);
    const n = parseFloat(t.replace(',', '.'));
    if (!isNaN(n) && n > 0) setPortion(p => ({ ...p, amount: n }));
  };
  const pickUnit = (u: FoodUnit) => {
    if (u === portion.unit) return;
    setPortion({ unit: u, amount: UNIT_DEFAULT[u] });
    setAmountText(String(UNIT_DEFAULT[u]));
  };

  const footer = (
    <View style={s.footer}>
      {guest && (
        <Txt variant="sub" tone="muted" style={s.center}>
          Saving needs a free account. This food stays here while you sign up.
        </Txt>
      )}
      <Button
        label={`Add to ${meal.toLowerCase()} · ${m.kcal} cal`}
        accessibilityLabel={`Add ${food.name} to ${meal.toLowerCase()}, ${m.kcal} calories`}
        icon="add"
        haptic={guest ? 'light' : 'success'}
        onPress={() => onAdd(food, portion, meal)}
      />
    </View>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title="Add food" footer={footer}>
      <View style={s.head}>
        <FoodThumb uri={food.imageUrl} />
        <View style={s.flex}>
          <Txt variant="bodyStrong" numberOfLines={2}>{food.name}</Txt>
          {!!food.brand && <Txt variant="sub" tone="muted" numberOfLines={1}>{food.brand}</Txt>}
        </View>
        <IconButton
          icon={isFavorite ? 'star' : 'star-outline'}
          tone={isFavorite ? 'accent' : 'muted'}
          label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          haptic="select"
          onPress={() => onToggleFavorite(food)}
        />
      </View>

      {food.ai && (
        <View style={s.note} accessibilityLiveRegion="polite">
          <Ionicons name="sparkles-outline" size={20} color={c.warn} />
          <Txt variant="sub" style={s.flex}>
            AI estimate from your photo ({CONFIDENCE[food.ai.confidence]}). Check the name, portion and numbers before adding.
          </Txt>
        </View>
      )}
      {!!dayNote && (
        <View style={s.note}>
          <Ionicons name="calendar-outline" size={20} color={c.textMuted} />
          <Txt variant="sub" style={s.flex}>{dayNote}</Txt>
        </View>
      )}

      {/* ── Portion ─────────────────────────────────────────────────────────── */}
      <SectionLabel style={s.label}>Portion</SectionLabel>
      <View style={s.portion}>
        <StepButton icon="remove" label="Less" disabled={!canLower} onPress={() => setAmount(Math.max(step, portion.amount - step))} />
        <View style={s.amountWrap}>
          <View style={s.amountRow}>
            <TextInput
              value={amountText}
              onChangeText={onType}
              keyboardType="decimal-pad"
              inputAccessoryViewID={DONE_BAR_ID}
              selectTextOnFocus
              selectionColor={c.accentFg}
              accessibilityLabel={`Amount in ${UNIT_LABEL[portion.unit].toLowerCase()}`}
              maxFontSizeMultiplier={1.3}
              style={s.amount}
            />
            <Txt variant="sub" tone="muted">{portion.unit === 'serving' ? (portion.amount === 1 ? 'serving' : 'servings') : portion.unit}</Txt>
          </View>
          <Txt variant="caption" tone="muted" numberOfLines={1}>
            {portion.unit === 'serving' ? `1 serving = ${food.serving} · ` : ''}{grams} g total
          </Txt>
        </View>
        <StepButton icon="add" label="More" onPress={() => setAmount(portion.amount + step)} />
      </View>
      <View style={s.units}>
        <ChipWrap>
          {FOOD_UNITS.map(u => (
            <Chip key={u} label={UNIT_LABEL[u]} selected={portion.unit === u} onPress={() => pickUnit(u)} />
          ))}
        </ChipWrap>
      </View>

      {/* ── Nutrition for this portion ──────────────────────────────────────── */}
      <SectionLabel style={s.label}>Nutrition</SectionLabel>
      <Animated.View entering={FadeIn} style={s.nutrition} accessible accessibilityLabel={`${m.kcal} calories, protein ${m.protein} grams, carbs ${m.carbs} grams, fat ${m.fat} grams`}>
        <View style={s.nutriCell}>
          <Txt variant="numLg">{m.kcal}</Txt>
          <Txt variant="caption" tone="muted">cal</Txt>
        </View>
        {([['Protein', m.protein], ['Carbs', m.carbs], ['Fat', m.fat]] as const).map(([label, v]) => (
          <View key={label} style={s.nutriCell}>
            <Txt variant="num">{v}<Txt variant="caption" tone="muted"> g</Txt></Txt>
            <Txt variant="caption" tone="muted">{label}</Txt>
          </View>
        ))}
      </Animated.View>

      {/* ── Meal ────────────────────────────────────────────────────────────── */}
      <SectionLabel style={s.label}>Meal</SectionLabel>
      <Segmented
        options={MEAL_ORDER}
        value={meal}
        onChange={setMeal}
        label="Meal"
      />
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.sm },
  note: {
    flexDirection: 'row', alignItems: 'flex-start', gap: space.sm,
    padding: space.md, marginTop: space.sm, borderRadius: radius.md, backgroundColor: c.panelHi,
  },
  label: { marginTop: space.xl, marginBottom: space.sm },
  portion: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    padding: space.xs, borderRadius: radius.md, backgroundColor: c.panelHi,
  },
  step: {
    width: minHit + 4, height: minHit + 4, borderRadius: radius.sm,
    alignItems: 'center', justifyContent: 'center', backgroundColor: c.panel,
  },
  stepOff: { opacity: 0.4 },
  amountWrap: { flex: 1, alignItems: 'center' },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  amount: {
    fontFamily: font.monoMedium, fontSize: 28, color: c.text,
    minWidth: 64, minHeight: 48, textAlign: 'center', padding: 0,
  },
  units: { marginTop: space.md },
  nutrition: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  nutriCell: { flex: 1, gap: 2 },
  footer: { gap: space.sm },
}));
