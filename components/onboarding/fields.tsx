/**
 * Setup's inputs: a big number between a minus and a plus, that can be typed
 * too, and a card for one option of a question.
 */

import { useEffect, useRef, type ReactNode } from 'react';
import { TextInput, View } from 'react-native';

import { DONE_BAR_ID } from '@/components/KeyboardDoneBar';
import { Icon, PressableScale, Txt, type IconName } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { typedWidth } from '@/lib/bigNumber';
import { font, haptic, makeStyles, minHit, space, useTheme } from '@/theme';

// ─── Number row ────────────────────────────────────────────────────────────────

/** Holding a button down keeps it going, after this long and then this often. */
const HOLD_AFTER_MS = 350;
const HOLD_EVERY_MS = 90;

function StepButton({ icon, label, onStep }: { icon: IconName; label: string; onStep: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  const latest = useRef(onStep);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => { latest.current = onStep; }, [onStep]);
  useEffect(() => () => clearInterval(timer.current), []);
  const stop = () => clearInterval(timer.current);
  const hold = () => {
    stop();
    timer.current = setInterval(() => { haptic('select'); latest.current(); }, HOLD_EVERY_MS);
  };
  return (
    <PressableScale
      onPress={onStep}
      haptic="select"
      delayLongPress={HOLD_AFTER_MS}
      onLongPress={hold}
      onPressOut={stop}
      accessibilityLabel={label}
      style={s.step}
    >
      <Icon name={icon} size={22} color={c.text} />
    </PressableScale>
  );
}

/** A question answered with a number. `children` are its fields; `onStep` gets -1 or 1. */
export function NumberRow({ label, sub, error, first, onStep, children }: {
  label: string;
  sub?: string;
  error?: string | null;
  first?: boolean;
  onStep: (by: -1 | 1) => void;
  children: ReactNode;
}) {
  const s = useStyles();
  return (
    <View style={[s.row, !first && s.line]}>
      <View style={s.words}>
        <Txt variant="bodyStrong">{label}</Txt>
        {error
          ? <Txt variant="sub" tone="danger" accessibilityLiveRegion="polite" style={s.sub}>{error}</Txt>
          : !!sub && <Txt variant="sub" tone="muted" style={s.sub}>{sub}</Txt>}
      </View>
      <StepButton icon="remove" label={`${label}, less`} onStep={() => onStep(-1)} />
      <View style={s.value}>{children}</View>
      <StepButton icon="add" label={`${label}, more`} onStep={() => onStep(1)} />
    </View>
  );
}

const SIZE = 44;
/** The font needs a line this tall. What its digits don't fill is taken back from the space around it. */
const BOX = Math.ceil(SIZE * 1.2);
const TRIM = (SIZE * 0.9 - BOX) / 2;
/** An answer that is only suggested so far. */
const NOT_YET = '#6A6A73';

/** Only the digits, and one point where a part of a whole makes sense. */
function cleanNumber(text: string, whole?: boolean): string {
  if (whole) return text.replace(/\D/g, '');
  const [head, ...rest] = text.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.');
  return rest.length ? `${head}.${rest.join('')}` : head;
}

/** The number itself. `suggested` shows in grey until there is an answer. */
export function NumberField({ label, value, suggested, unit, whole, maxLength = 5, onChangeText, onBlur }: {
  /** Read by screen readers: "Weight in pounds". */
  label: string;
  value: string;
  suggested: string;
  unit?: string;
  /** No decimals. */
  whole?: boolean;
  maxLength?: number;
  onChangeText: (v: string) => void;
  onBlur?: () => void;
}) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={t => onChangeText(cleanNumber(t, whole))}
        onBlur={onBlur}
        placeholder={suggested}
        placeholderTextColor={NOT_YET}
        selectionColor={c.accentFg}
        keyboardType={whole ? 'number-pad' : 'decimal-pad'}
        inputAccessoryViewID={DONE_BAR_ID}
        selectTextOnFocus
        maxLength={maxLength}
        maxFontSizeMultiplier={1}
        style={{
          fontFamily: font.displayBlack, fontSize: SIZE, letterSpacing: 0.2, color: c.text, textAlign: 'center', padding: 0,
          height: BOX, marginVertical: TRIM, width: typedWidth(value || suggested, SIZE),
        }}
      />
      {!!unit && <Txt variant="numSm" tone="soft" maxFontSizeMultiplier={1.2} style={{ marginBottom: 1 }}>{unit}</Txt>}
    </View>
  );
}

// ─── Choice ────────────────────────────────────────────────────────────────────

/** One option of a question. The picked one is violet and has a check mark. */
export function Choice({ title, sub, selected, onPress }: { title: string; sub: string; selected: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected }}
      accessibilityLabel={`${title}. ${sub}`}
      style={[s.choice, selected && s.picked]}
    >
      <View style={{ flex: 1 }}>
        <Big size={29} black color={selected ? c.onAccent : c.text}>{title}</Big>
        <Txt variant="sub" tone="muted" style={[{ marginTop: 6 }, selected && s.pickedSub]}>{sub}</Txt>
      </View>
      {selected && <Icon name="checkmark" size={22} color={c.onAccent} />}
    </PressableScale>
  );
}

const PICKED_GLOSS = 'inset 0px 2px 0px rgba(255,255,255,0.45), inset 0px -3px 0px rgba(0,0,0,0.14)';

const useStyles = makeStyles(c => ({
  row: { minHeight: 92, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 7 },
  line: { borderTopWidth: 1, borderTopColor: c.line },
  words: { flex: 1 },
  sub: { marginTop: 2 },
  value: { minWidth: 112, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 5, marginBottom: 3 },
  step: {
    width: minHit, height: minHit, borderRadius: minHit / 2, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.panelHiBorder,
  },

  choice: {
    minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: space.md,
    paddingVertical: 16, paddingHorizontal: 18, borderRadius: 20,
    backgroundColor: c.panel, boxShadow: c.panelEdge,
  },
  picked: { backgroundColor: c.violet, boxShadow: PICKED_GLOSS },
  pickedSub: { color: '#1D1240' },
}));
