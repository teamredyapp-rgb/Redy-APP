/**
 * One food before it is logged: how much of it, what that comes to, and which meal it
 * goes to. A food read from a photo says so, so it gets checked here first.
 */

import { useState } from 'react';
import { TextInput, useWindowDimensions, View } from 'react-native';

import { DONE_BAR_ID } from '@/components/KeyboardDoneBar';
import { Button, Icon, IconButton, PressableScale, Txt, type IconName } from '@/components/ui';
import { Big, Three } from '@/components/ui/figures';
import { Segmented } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { fitNumber } from '@/lib/bigNumber';
import { font, layout, makeStyles, space, useTheme } from '@/theme';
import { macroList, Split } from './Macros';
import {
  ONE_SERVING,
  UNIT_DEFAULT,
  UNIT_STEP,
  macrosFor,
  unitWord,
  type FoodResult,
  type FoodUnit,
  type MealType,
  type Portion,
} from './types';

const CONFIDENCE: Record<'high' | 'medium' | 'low', string> = {
  high: 'fairly sure', medium: 'not fully sure', low: 'unsure',
};

const MEALS: readonly MealType[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const UNITS = ['oz', 'g', 'serving', 'more'] as const;
const MORE_UNITS = ['cup', 'tbsp', 'tsp', 'ml'] as const;
const UNIT_NAMES = { oz: 'Ounces', g: 'Grams', serving: 'Servings', more: 'More' };
const MORE_NAMES = { cup: 'Cups', tbsp: 'Tbsp', tsp: 'Tsp', ml: 'ml' };

const NUMBER = 124;
const STEP = 56;

function StepButton({ icon, label, onPress, disabled }: {
  icon: 'add' | 'remove'; label: string; onPress: () => void; disabled?: boolean;
}) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <PressableScale onPress={onPress} disabled={disabled} haptic="select" accessibilityLabel={label} style={[s.step, disabled && { opacity: 0.4 }]}>
      <Icon name={icon} size={24} color={c.text} />
    </PressableScale>
  );
}

function Note({ icon, color, children }: { icon: IconName; color: string; children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.sm }}>
      <Icon name={icon} size={20} color={color} />
      <Txt variant="sub" tone="soft" style={{ flex: 1 }}>{children}</Txt>
    </View>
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
  const { width } = useWindowDimensions();
  const [portion, setPortion] = useState<Portion>(ONE_SERVING);
  const [amountText, setAmountText] = useState('1');
  const [typing, setTyping] = useState(false);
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
  const step = UNIT_STEP[portion.unit];
  const word = unitWord(portion);
  const more = MORE_UNITS.find(u => u === portion.unit);
  const size = fitNumber(amountText, width - layout.screenPad * 2 - STEP * 2 - 24 - word.length * 10.5, NUMBER);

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
  const pickUnit = (unit: FoodUnit) => {
    if (unit === portion.unit) return;
    setPortion({ unit, amount: UNIT_DEFAULT[unit] });
    setAmountText(String(UNIT_DEFAULT[unit]));
  };

  const footer = (
    <>
      {guest && <Txt variant="sub" tone="muted" style={s.hint}>Saving needs a free account. This food stays here while you sign up.</Txt>}
      {!!dayNote && <Txt variant="sub" tone="muted" style={s.hint}>{dayNote}</Txt>}
      <Button
        label={`Add ${m.kcal.toLocaleString()} cal`}
        accessibilityLabel={`Add ${food.name} to ${meal.toLowerCase()}, ${m.kcal} calories`}
        haptic={guest ? 'light' : 'success'}
        onPress={() => onAdd(food, portion, meal)}
      />
    </>
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={food.name}
      sub={`${food.brand ? `${food.brand}. ` : ''}${food.serving} is ${food.kcalPerServing.toLocaleString()} cal.`}
      footer={footer}
      action={(
        <IconButton
          icon={isFavorite ? 'heart' : 'heart-outline'}
          tone={isFavorite ? 'danger' : 'text'}
          label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          haptic="select"
          onPress={() => onToggleFavorite(food)}
        />
      )}
    >
      {food.ai && (
        <Note icon="camera-outline" color={c.warn}>
          {`An AI estimate from your photo, ${CONFIDENCE[food.ai.confidence]}. Check the name, the portion and the numbers.`}
        </Note>
      )}

      <View style={s.amount}>
        <StepButton icon="remove" label="Less" disabled={portion.amount <= step} onPress={() => setAmount(Math.max(step, portion.amount - step))} />
        <View style={s.middle}>
          <View style={s.number}>
            <Big size={size} black line={0.8} maxFontSizeMultiplier={1}>{amountText || ' '}</Big>
            {typing && <View style={{ width: 3, height: size * 0.72, marginLeft: 4, marginBottom: size * 0.04, backgroundColor: c.accent, alignSelf: 'flex-end' }} />}
            <Txt tone="soft" maxFontSizeMultiplier={1} style={s.unit}>{word}</Txt>
          </View>
          {/* The field itself is see-through, and its letters too small to see selected: a phone
              cuts the top off letters this big in a text field */}
          <TextInput
            value={amountText}
            onChangeText={onType}
            onFocus={() => setTyping(true)}
            onBlur={() => { setTyping(false); setAmountText(String(portion.amount)); }}
            keyboardType="decimal-pad"
            inputAccessoryViewID={DONE_BAR_ID}
            selectTextOnFocus
            caretHidden
            selectionColor="transparent"
            maxLength={6}
            accessibilityLabel={`Amount in ${word}`}
            style={s.input}
          />
        </View>
        <StepButton icon="add" label="More" onPress={() => setAmount(portion.amount + step)} />
      </View>

      <Segmented
        options={UNITS}
        labels={UNIT_NAMES}
        value={more ? 'more' : portion.unit as (typeof UNITS)[number]}
        onChange={u => pickUnit(u === 'more' ? 'cup' : u)}
        label="Unit"
      />
      {more && (
        <View style={{ marginTop: space.sm }}>
          <Segmented options={MORE_UNITS} labels={MORE_NAMES} value={more} onChange={pickUnit} label="More units" />
        </View>
      )}

      <View style={s.macros}>
        <Three items={macroList(c).map(x => ({ value: m[x.key], unit: 'g', label: x.label, color: x.color }))} />
        <View style={{ marginTop: 14 }}><Split of={m} height={9} /></View>
      </View>

      <Txt variant="label" style={s.label}>Meal</Txt>
      <Segmented options={MEALS} value={meal} onChange={setMeal} label="Meal" />
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  hint: { textAlign: 'center', paddingHorizontal: 12, paddingBottom: 10 },
  amount: { flexDirection: 'row', alignItems: 'center', marginTop: 14, marginBottom: 16 },
  step: {
    width: STEP, height: STEP, borderRadius: STEP / 2, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.border, boxShadow: 'inset 0px 1.5px 0px rgba(255,255,255,0.14)',
  },
  middle: { flex: 1, minHeight: NUMBER * 0.8, alignItems: 'center', justifyContent: 'center' },
  number: { flexDirection: 'row', alignItems: 'baseline' },
  unit: { fontFamily: font.bold, fontSize: 20, lineHeight: 24, marginLeft: 6 },
  input: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, textAlign: 'center', fontSize: 1,
    color: 'transparent', backgroundColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0,
  },
  macros: { marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.meterOff },
  label: { marginTop: 20, marginBottom: 7 },
}));
