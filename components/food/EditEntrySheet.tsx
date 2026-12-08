/**
 * Edit a logged food: calories and macros, Save, and Delete (undone from the
 * toast that follows, rather than confirmed up front).
 */

import { useState } from 'react';
import { View } from 'react-native';

import { DONE_BAR_ID } from '@/components/KeyboardDoneBar';
import { Button, Txt } from '@/components/ui';
import { TextField } from '@/components/ui/forms';
import { Sheet } from '@/components/ui/Sheet';
import { makeStyles, space, type } from '@/theme';
import type { LoggedFood, Macros } from './types';

const FIELDS = [
  { key: 'kcal', label: 'Calories', unit: 'cal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbs', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
] as const;

type Texts = Record<keyof Macros, string>;

const textsFor = (e: LoggedFood): Texts => ({
  kcal: String(e.kcal), protein: String(e.protein), carbs: String(e.carbs), fat: String(e.fat),
});

const parse = (t: string) => {
  const n = parseFloat(t.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export function EditEntrySheet({ entry, visible, onClose, onSave, onDelete }: {
  entry: LoggedFood | null;
  visible: boolean;
  onClose: () => void;
  onSave: (entry: LoggedFood, values: Macros) => void;
  onDelete: (entry: LoggedFood) => void;
}) {
  const s = useStyles();
  const [texts, setTexts] = useState<Texts>({ kcal: '', protein: '', carbs: '', fat: '' });

  // Fill the fields from the entry each time the sheet opens
  const [openFor, setOpenFor] = useState<LoggedFood | null>(null);
  if (visible && entry && entry !== openFor) {
    setOpenFor(entry);
    setTexts(textsFor(entry));
  }
  if (!visible && openFor) setOpenFor(null);

  if (!entry) return null;

  const save = () => onSave(entry, {
    kcal: Math.round(parse(texts.kcal)),
    protein: Math.round(parse(texts.protein) * 10) / 10,
    carbs: Math.round(parse(texts.carbs) * 10) / 10,
    fat: Math.round(parse(texts.fat) * 10) / 10,
  });

  const footer = (
    <View style={s.footer}>
      <Button label="Save changes" icon="checkmark" haptic="success" onPress={save} />
      <Button
        label="Delete entry"
        variant="danger"
        size="md"
        icon="trash-outline"
        haptic="warning"
        onPress={() => onDelete(entry)}
        accessibilityLabel={`Delete ${entry.name} from your log`}
      />
    </View>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title="Edit entry" footer={footer}>
      <Txt variant="bodyStrong" numberOfLines={2}>{entry.name}</Txt>
      <Txt variant="sub" tone="muted" style={s.meta}>{[entry.meal, entry.time].filter(Boolean).join(' · ')}</Txt>
      <View style={s.grid}>
        {FIELDS.map(f => (
          <View key={f.key} style={s.cell}>
            <TextField
              label={`${f.label} (${f.unit})`}
              value={texts[f.key]}
              onChangeText={(t) => setTexts(prev => ({ ...prev, [f.key]: t }))}
              keyboardType="decimal-pad"
              inputAccessoryViewID={DONE_BAR_ID}
              selectTextOnFocus
              style={s.num}
            />
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  meta: { marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.xl },
  cell: { flexBasis: '46%', flexGrow: 1 },
  num: { ...type.num },
  footer: { gap: space.sm },
}));
