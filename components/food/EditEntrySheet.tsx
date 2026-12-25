/**
 * Something you ate: change its calories and macros, or delete it (undone from the toast
 * that follows, rather than confirmed up front).
 */

import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { DONE_BAR_ID } from '@/components/KeyboardDoneBar';
import { Button, Txt } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { font, layout, makeStyles, radius, useTheme } from '@/theme';
import { macroList } from './Macros';
import { round1, type LoggedFood, type Macros } from './types';

type Texts = Record<keyof Macros, string>;

const textsFor = (e: LoggedFood): Texts => ({
  kcal: String(e.kcal), protein: String(e.protein), carbs: String(e.carbs), fat: String(e.fat),
});

const parse = (t: string) => {
  const n = parseFloat(t.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

function NumberRow({ label, unit, color, first, value, onChange }: {
  label: string; unit: string; color: string; first?: boolean; value: string; onChange: (t: string) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.row, first && { borderTopWidth: 0 }]}>
      <View style={[s.tick, { backgroundColor: color }]} />
      <Txt variant="bodyStrong" style={{ flex: 1 }}>{label}</Txt>
      <View style={[s.field, focused && { borderColor: c.text }]}>
        <TextInput
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="decimal-pad"
          inputAccessoryViewID={DONE_BAR_ID}
          selectTextOnFocus
          selectionColor={c.accentFg}
          maxLength={6}
          maxFontSizeMultiplier={1.2}
          accessibilityLabel={`${label} in ${unit === 'g' ? 'grams' : 'calories'}`}
          style={s.input}
        />
        <Txt variant="numSm" tone="muted" maxFontSizeMultiplier={1.2} style={{ width: 27 }}>{unit}</Txt>
      </View>
    </View>
  );
}

export function EditEntrySheet({ entry, visible, onClose, onSave, onDelete }: {
  entry: LoggedFood | null;
  visible: boolean;
  onClose: () => void;
  onSave: (entry: LoggedFood, values: Macros) => void;
  onDelete: (entry: LoggedFood) => void;
}) {
  const { c } = useTheme();
  const [texts, setTexts] = useState<Texts>({ kcal: '', protein: '', carbs: '', fat: '' });

  // Fill the fields from the entry each time the sheet opens
  const [openFor, setOpenFor] = useState<LoggedFood | null>(null);
  if (visible && entry && entry !== openFor) {
    setOpenFor(entry);
    setTexts(textsFor(entry));
  }
  if (!visible && openFor) setOpenFor(null);

  if (!entry) return null;

  const change = (key: keyof Macros) => (t: string) => setTexts(prev => ({ ...prev, [key]: t }));
  const save = () => onSave(entry, {
    kcal: Math.round(parse(texts.kcal)),
    protein: round1(parse(texts.protein)),
    carbs: round1(parse(texts.carbs)),
    fat: round1(parse(texts.fat)),
  });

  const footer = (
    <View style={{ gap: 10 }}>
      <Button label="Save" haptic="success" onPress={save} />
      <Button
        label="Delete it"
        variant="remove"
        icon="trash-outline"
        haptic="warning"
        onPress={() => onDelete(entry)}
        accessibilityLabel={`Delete ${entry.name} from your log`}
      />
    </View>
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={entry.name}
      sub={`In ${[entry.meal.toLowerCase(), entry.time].filter(Boolean).join(', ')}`}
      footer={footer}
    >
      <NumberRow first label="Calories" unit="cal" color={c.accent} value={texts.kcal} onChange={change('kcal')} />
      {macroList(c).map(m => (
        <NumberRow key={m.key} label={m.label} unit="g" color={m.color} value={texts[m.key]} onChange={change(m.key)} />
      ))}
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, borderTopWidth: 1, borderTopColor: c.line },
  tick: { width: 6, height: 36, borderRadius: 3 },
  field: {
    width: 150, minHeight: layout.field, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14,
    borderRadius: radius.md, borderWidth: 1.5, borderColor: c.panelHiBorder, backgroundColor: c.field,
  },
  input: {
    flex: 1, minWidth: 0, minHeight: 50, padding: 0, textAlign: 'right', fontFamily: font.display, fontSize: 30, color: c.text,
    outlineStyle: 'solid', outlineWidth: 0,
  },
}));
