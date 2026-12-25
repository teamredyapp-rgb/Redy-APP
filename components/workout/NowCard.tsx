/**
 * The set in front of you: weight and reps as big as they go, with a step up and
 * down for each. Tapping a number opens the keypad, and with it the reps you had left.
 */

import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { PressableScale, Txt } from '@/components/ui';
import { Big, Unit } from '@/components/ui/figures';
import { Segmented } from '@/components/ui/Segmented';
import type { Numbers } from '@/lib/liftHistory';
import type { WorkSet, WorkoutExercise } from '@/lib/workoutContext';
import { font, haptic, layout, makeStyles, minHit, useTheme } from '@/theme';
import { RIR, SET_TYPES, stepReps, stepWeight } from './format';

export type Field = 'weight' | 'reps';
export type Side = 'left' | 'right';

const PAD = 16;
const GAP = 10;
const TIMES_W = 14;
const NUMBER = 92;
/** A digit and a point in Big Shoulders Black, as a share of the size. */
const DIGIT = 0.47;
const POINT = 0.2;

/** As big as it goes next to its unit. */
function numberSize(text: string, room: number): number {
  const wide = [...text].reduce((w, ch) => w + (ch === '.' ? POINT : DIGIT), 0);
  return Math.min(NUMBER, Math.floor(room / Math.max(wide, DIGIT)));
}

function Cursor({ height }: { height: number }) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const on = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    on.set(withRepeat(withSequence(withDelay(480, withTiming(0, { duration: 90 })), withDelay(380, withTiming(1, { duration: 90 }))), -1));
    return () => cancelAnimation(on);
  }, [on, still]);
  const blink = useAnimatedStyle(() => ({ opacity: on.get() }));
  return <Animated.View style={[{ width: 3, height, marginLeft: 5, marginRight: 2, marginBottom: 2, backgroundColor: c.accent }, blink]} />;
}

/** What is typed for a side, and what counts when nothing is. */
export function valueOf(set: WorkSet, field: Field, side: Side, suggested: Numbers): { typed: string; shown: string } {
  const left = field === 'weight' ? set.weight : set.reps;
  const typed = side === 'left' ? left : (field === 'weight' ? set.rWeight : set.rReps) ?? '';
  return { typed, shown: typed || (side === 'right' ? left : '') || suggested[field] || '0' };
}

export const change = (field: Field, side: Side, value: string): Partial<WorkSet> =>
  side === 'left' ? { [field]: value } : { [field === 'weight' ? 'rWeight' : 'rReps']: value };

export function NowCard({ ex, index, last, suggested, side, onSide, typing, cleared, onChange, onType, onTitle, onRirHelp }: {
  ex: WorkoutExercise;
  index: number;
  last: Numbers | null;
  suggested: Numbers;
  side: Side;
  onSide: (side: Side) => void;
  /** The number the keypad is writing in, or null when it is closed. */
  typing: Field | null;
  /** Everything typed in it was deleted, so the suggestion shows through in grey. */
  cleared: boolean;
  onChange: (changes: Partial<WorkSet>) => void;
  onType: (field: Field) => void;
  onTitle: () => void;
  onRirHelp: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const width = useWindowDimensions().width - layout.dockPad * 2 - PAD * 2;
  const column = (width - GAP * 2 - TIMES_W) / 2;
  const set = ex.sets[index];
  const n = index + 1;
  const type = SET_TYPES[set.type];
  const sideName = ex.unilateral ? `, ${side} side` : '';
  const lastText = last && [last.weight && parseFloat(last.weight) > 0 ? `${last.weight}${typing ? '' : ' lb'}` : '', last.reps && `${last.reps}${typing ? '' : last.reps === '1' ? ' rep' : ' reps'}`].filter(Boolean).join(' × ');

  const number = (field: Field) => {
    const { shown } = valueOf(set, field, side, suggested);
    const unit = field === 'weight' ? 'lb' : shown === '1' ? 'rep' : 'reps';
    const on = typing === field;
    const size = numberSize(shown, column - (field === 'weight' ? 22 : 42) - (on ? 10 : 0));
    const grey = shown === '0' || (on && cleared);
    return (
      <PressableScale
        onPress={() => onType(field)}
        accessibilityLabel={`Set ${n}${sideName}, ${field === 'weight' ? `weight ${shown} pounds` : `${shown} ${unit}`}`}
        accessibilityHint="Opens the number pad"
        style={[s.number, typing && { borderBottomWidth: 3, borderBottomColor: on ? c.accent : c.panelHiBorder, paddingBottom: 8 }]}
      >
        <Big size={size} black line={0.82} color={grey ? c.textMuted : undefined} numberOfLines={1} maxFontSizeMultiplier={1}>
          {shown}{!on && <Unit size={17} bold color={c.textSoft}>{unit}</Unit>}
        </Big>
        {on && <><Cursor height={size * 0.76} /><Txt variant="bodyStrong" tone="soft" maxFontSizeMultiplier={1} style={s.typedUnit}>{unit}</Txt></>}
      </PressableScale>
    );
  };

  const steps = (field: Field) => {
    const { shown } = valueOf(set, field, side, suggested);
    const step = field === 'weight' ? stepWeight : stepReps;
    const words = field === 'weight' ? ['Less weight', 'More weight'] : ['Fewer reps', 'More reps'];
    return (
      <View style={s.steps}>
        {([-1, 1] as const).map((by, i) => (
          <PressableScale
            key={by}
            haptic="select"
            onPress={() => onChange(change(field, side, step(shown, by)))}
            accessibilityLabel={words[i]}
            accessibilityHint={`Now ${shown}`}
            style={s.step}
          >
            <Txt style={s.sign} maxFontSizeMultiplier={1}>{by < 0 ? '−' : '+'}</Txt>
          </PressableScale>
        ))}
      </View>
    );
  };

  return (
    <View style={[s.card, typing && { paddingBottom: 18 }]}>
      <View style={s.head}>
        <PressableScale onPress={onTitle} haptic="select" accessibilityLabel={`Set ${n}, ${type.label}`} accessibilityHint="Change the set type or delete the set" hitSlop={10} style={{ flexShrink: 1 }}>
          <Big size={28} black numberOfLines={2}>
            {typing ? `${ex.name}, set ${n}` : `Set ${n}`}
            {set.type !== 'WS' && <Unit size={15} bold color={type.color(c)}>{` ${type.label}`}</Unit>}
          </Big>
        </PressableScale>
        {!!lastText && <Txt variant="sub" tone="soft" style={{ flexShrink: 0 }}>{typing ? 'Last ' : 'Last time '}{lastText}</Txt>}
      </View>

      {ex.unilateral && (
        <View style={{ marginTop: 12 }}>
          <Segmented options={['left', 'right'] as const} labels={{ left: 'Left side', right: 'Right side' }} value={side} onChange={onSide} label="Side" />
        </View>
      )}

      <View style={[s.pair, { marginTop: typing ? 16 : 10 }]}>
        <View style={{ width: column }}>{number('weight')}</View>
        <Txt style={[s.times, typing && { paddingBottom: 18 }]} importantForAccessibility="no" accessibilityElementsHidden>×</Txt>
        <View style={{ width: column }}>{number('reps')}</View>
      </View>

      {!typing && (
        <View style={[s.pair, { marginTop: 6 }]}>
          <View style={{ width: column }}>{steps('weight')}</View>
          <View style={{ width: TIMES_W }} />
          <View style={{ width: column }}>{steps('reps')}</View>
        </View>
      )}

      {typing && (
        <>
          <PressableScale onPress={onRirHelp} accessibilityLabel={`Reps you had left: ${RIR[set.rir]?.words ?? ''}`} accessibilityHint="Explains reps you had left" style={s.rirHead}>
            <Txt variant="button" style={{ lineHeight: 20 }}>Reps you had left</Txt>
            <Txt variant="subStrong" style={{ color: RIR[set.rir]?.color(c) }}>{RIR[set.rir]?.words}</Txt>
          </PressableScale>
          <View style={s.rir} accessibilityRole="radiogroup" accessibilityLabel="Reps you had left">
            {RIR.map((r, value) => {
              const on = value === set.rir;
              return (
                <PressableScale
                  key={r.label}
                  onPress={() => { if (!on) { haptic('select'); onChange({ rir: value }); } }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={r.words}
                  style={[s.rirCell, on && { backgroundColor: r.color(c) }]}
                >
                  <Big size={22} maxFontSizeMultiplier={1.1} color={on ? '#000000' : r.color(c)}>{r.label}</Big>
                </PressableScale>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  card: {
    zIndex: 2, borderRadius: 26, backgroundColor: '#16161A', paddingTop: 14, paddingHorizontal: PAD, paddingBottom: 16,
    boxShadow: '0px -14px 26px -6px rgba(0,0,0,0.85), inset 0px 1.5px 0px rgba(255,255,255,0.22), inset 0px 0px 0px 1px rgba(255,255,255,0.08)',
  },
  head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: 10, rowGap: 4 },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: GAP },
  number: { flexDirection: 'row', alignItems: 'flex-end', minHeight: 75 },
  typedUnit: { marginLeft: 4, marginBottom: -2 },
  times: { width: TIMES_W, textAlign: 'center', fontSize: 26, lineHeight: 26, color: c.textMuted, paddingBottom: 7 },
  steps: { flexDirection: 'row', gap: 8 },
  sign: { fontFamily: font.semibold, fontSize: 24, lineHeight: 28, color: c.text },
  step: { width: 52, height: minHit, borderRadius: 12, borderWidth: 1.5, borderColor: c.border, alignItems: 'center', justifyContent: 'center' },

  rirHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 20, marginBottom: 9 },
  rir: { flexDirection: 'row', gap: 2, padding: 4, borderRadius: 16, backgroundColor: '#0B0B0D' },
  rirCell: { flex: 1, minHeight: minHit, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
}));

/** Remembers which side is being written, and starts every set on the left. */
export function useSide(setId: string | undefined) {
  const [at, setAt] = useState<{ setId?: string; side: Side }>({ side: 'left' });
  const side: Side = at.setId === setId ? at.side : 'left';
  return [side, (next: Side) => setAt({ setId, side: next })] as const;
}
