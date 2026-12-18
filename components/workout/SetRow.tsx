/**
 * One set, a stop on the exercise's rail: the round set number (opens type /
 * delete), "weight × reps" as two tiles that carry their own unit, and the big
 * round "done" check. The link above it lights up once the set before is
 * logged, and holds the rest clock. Empty tiles show the suggested numbers in
 * grey; logging the set takes them, so repeating last time is one tap. A set with no
 * reps at all is never logged silently: the row says so and opens the reps field.
 */

import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { StyleSheet, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

import { DONE_BAR_ID } from '@/components/KeyboardDoneBar';
import { PressableScale, Txt, type IconName, type Tone } from '@/components/ui';
import { Segmented } from '@/components/ui/Segmented';
import { topWeight } from '@/lib/sets';
import { useWorkoutSeconds, type WorkSet, type WorkoutExercise } from '@/lib/workoutContext';
import { haptic, makeStyles, minHit, radius, space, spring, type, useTheme } from '@/theme';
import { fmtDiff, fmtRestClock, fmtRestWords, hasReps, RIR_LABELS, SET_TYPES, type Ghost } from './format';
import { COL_GAP, DONE_W, FIELD_H, listEnter, listExit, listLayout, SET_W, SIDE_W } from './layout';
import type { RowRef } from './useKeyboardReveal';

const RIR_OPTIONS = ['0', '1', '2', '3', '4', '5'] as const;
/** Room under a tile's number for its unit. */
const UNIT_H = 22;

/** Keep only what the keypad should produce; a comma (European keypads) becomes a point. */
const cleanWeight = (t: string) => t.replace(',', '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
const cleanReps = (t: string) => t.replace(/[^0-9]/g, '');

// ─── Pieces ────────────────────────────────────────────────────────────────────

function SetField({
  value, ghost, unit, onChangeText, done, progress, keyboardType, label, inputRef, onFocus, maxLength,
}: {
  value: string;
  ghost: string;
  unit: string;
  onChangeText: (t: string) => void;
  done: boolean;
  progress: SharedValue<number>;
  keyboardType: KeyboardTypeOptions;
  label: string;
  inputRef?: RefObject<ComponentRef<typeof TextInput> | null>;
  onFocus: () => void;
  maxLength: number;
}) {
  const { c } = useTheme();
  const s = useStyles();
  // The input box fades away once the set is logged, so logged rows read as settled
  const box = useAnimatedStyle(() => ({ opacity: 1 - progress.get() }));
  return (
    <View style={s.field}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, s.fieldBox, box]} />
      {/* Under the input, so a tap on the unit still lands in the field */}
      <Txt
        variant="caption"
        tone="muted"
        maxFontSizeMultiplier={1.1}
        importantForAccessibility="no"
        accessibilityElementsHidden
        style={s.unit}
      >
        {unit}
      </Txt>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        onFocus={onFocus}
        placeholder={done ? '–' : ghost}
        placeholderTextColor={c.textMuted}
        selectionColor={c.accentFg}
        keyboardType={keyboardType}
        inputAccessoryViewID={DONE_BAR_ID}
        editable={!done}
        selectTextOnFocus
        maxLength={maxLength}
        maxFontSizeMultiplier={1.3}
        accessibilityLabel={label}
        accessibilityHint={!done && !value && ghost ? `Suggested ${ghost}` : undefined}
        style={s.input}
      />
    </View>
  );
}

function DoneCheck({
  done, progress, onPress, height, label, hint,
}: {
  done: boolean; progress: SharedValue<number>; onPress: () => void; height: number; label: string; hint?: string;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const fill = useAnimatedStyle(() => ({ opacity: progress.get(), transform: [{ scale: 0.9 + 0.1 * progress.get() }] }));
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={[s.check, { height }, done && s.checkDone]}
    >
      <Ionicons name="checkmark" size={26} color={c.textMuted} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, s.checkFill, fill]}>
        <Ionicons name="checkmark" size={26} color={c.onAccent} />
      </Animated.View>
    </PressableScale>
  );
}

/** Time since the previous set was logged, on the link into the set that comes next. */
function RestLine({ since, startedAt }: { since: number; startedAt: number }) {
  const { c } = useTheme();
  const s = useStyles();
  const seconds = useWorkoutSeconds();
  // Both clocks count from the workout start, so this stays pure and exact
  const rest = Math.max(0, seconds - Math.floor((since - startedAt) / 1000));
  return (
    <Animated.View
      entering={listEnter}
      exiting={listExit}
      style={s.rest}
      accessible
      accessibilityLabel={`Resting for ${fmtRestWords(rest)}`}
    >
      <Ionicons name="timer-outline" size={14} color={c.accentFg} />
      <Txt variant="numSm" tone="accent">{fmtRestClock(rest)}</Txt>
      <Txt variant="caption" tone="muted">rest</Txt>
    </Animated.View>
  );
}

function RirControl({ value, onChange, onHelp }: { value: number; onChange: (v: number) => void; onHelp: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.rir}>
      <View style={s.rirHead}>
        <PressableScale onPress={onHelp} accessibilityLabel="What is reps in reserve?" style={s.rirHelp}>
          <Txt variant="sub">Reps in reserve</Txt>
          <Ionicons name="help-circle-outline" size={20} color={c.textMuted} />
        </PressableScale>
        <Txt variant="sub" tone="muted" numberOfLines={1}>{RIR_LABELS[value] ?? ''}</Txt>
      </View>
      <Segmented
        options={RIR_OPTIONS}
        value={String(Math.min(Math.max(value, 0), 5)) as (typeof RIR_OPTIONS)[number]}
        onChange={v => onChange(Number(v))}
        label="Reps in reserve"
        labels={{ 5: '5+' }}
      />
    </View>
  );
}

function Hint({ icon, tone, text }: { icon: IconName; tone: Tone; text: string }) {
  const { c } = useTheme();
  const s = useStyles();
  const color = tone === 'accent' ? c.accentFg : tone === 'warn' ? c.warn : c.textMuted;
  return (
    <Animated.View entering={listEnter} exiting={listExit} style={s.hint} accessibilityLiveRegion="polite">
      <Ionicons name={icon} size={16} color={color} />
      <Txt variant="caption" tone={tone}>{text}</Txt>
    </Animated.View>
  );
}

// ─── Row ───────────────────────────────────────────────────────────────────────

export function SetRow({
  ex, set, index, ghost, best, restSince, startedAt, showRir, prevDone,
  onChange, onComplete, onOpenSet, onRirHelp, onFocusRow,
}: {
  ex: WorkoutExercise;
  set: WorkSet;
  index: number;
  ghost: Ghost;
  /** Weight to beat for the live PR hint (0 = nothing to compare with). */
  best: number;
  /** When set, the previous set was logged at this time: show the rest clock. */
  restSince: number | null;
  startedAt: number;
  /** The next set to do shows the reps-in-reserve picker. */
  showRir: boolean;
  /** The set before this one is logged: the link into this set is lit. */
  prevDone: boolean;
  onChange: (changes: Partial<WorkSet>) => void;
  /** Returns false when there is nothing to log yet. */
  onComplete: () => boolean;
  onOpenSet: () => void;
  onRirHelp: () => void;
  onFocusRow: (row: RowRef | null) => void;
}) {
  const s = useStyles();
  const n = index + 1;
  const unilateral = !!ex.unilateral;
  const rowRef = useRef<RowRef>(null);
  const repsRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [askedForReps, setAskedForReps] = useState(false);

  const progress = useSharedValue(set.done ? 1 : 0);
  useEffect(() => { progress.set(withSpring(set.done ? 1 : 0, spring.snappy)); }, [set.done, progress]);

  const focusRow = () => onFocusRow(rowRef.current);

  const press = () => {
    if (set.done) { onChange({ done: false, doneAt: null }); return; }
    if (onComplete()) { setAskedForReps(false); return; }
    // Nothing to log: say so and open the reps field
    setAskedForReps(true);
    haptic('warning');
    repsRef.current?.focus();
  };

  // Live hint while typing: would this set be a PR?
  const typed = topWeight(set.weight, unilateral ? set.rWeight : undefined);
  let hint: { icon: IconName; tone: Tone; text: string } | null = null;
  if (!set.done && askedForReps && !hasReps(ex, set)) {
    hint = { icon: 'alert-circle-outline', tone: 'warn', text: 'Enter reps to log this set' };
  } else if (!set.done && best > 0 && typed > best) {
    hint = { icon: 'trophy-outline', tone: 'accent', text: `PR by ${fmtDiff(typed, best)} lbs` };
  } else if (!set.done && best > 0 && typed === best) {
    hint = { icon: 'trophy-outline', tone: 'muted', text: 'Matches your best' };
  }

  const willFill = !set.done && ((!set.weight && !!ghost.weight) || (!set.reps && !!ghost.reps));
  const sides = unilateral ? (['L', 'R'] as const) : (['L'] as const);
  const checkH = unilateral ? FIELD_H * 2 + space.xs : FIELD_H;

  return (
    <Animated.View layout={listLayout} entering={listEnter} exiting={listExit} style={s.row}>
      {index > 0 && (
        <View style={s.link}>
          <View style={s.linkCol}><View style={[s.tick, prevDone && s.tickOn]} /></View>
          {restSince !== null && !set.done && <RestLine since={restSince} startedAt={startedAt} />}
        </View>
      )}

      <View ref={rowRef} style={s.line}>
        <PressableScale
          onPress={onOpenSet}
          accessibilityLabel={`Set ${n}, ${SET_TYPES[set.type].label}`}
          accessibilityHint="Change the set type or delete the set"
          style={s.badge}
        >
          <Txt variant="num">{n}</Txt>
          {set.type !== 'WS' && <Txt variant="caption" tone="muted">{set.type}</Txt>}
        </PressableScale>

        <View style={s.sides}>
          {sides.map(side => {
            const right = side === 'R';
            const sideName = unilateral ? (right ? 'right ' : 'left ') : '';
            return (
              <View key={side} style={s.sideLine}>
                {unilateral && <Txt variant="caption" tone="muted" style={s.sideTag}>{side}</Txt>}
                <SetField
                  value={right ? set.rWeight ?? '' : set.weight}
                  // The right side suggests the left side's weight (usually the same dumbbell)
                  ghost={right ? set.weight || ghost.weight : ghost.weight}
                  unit="lbs"
                  onChangeText={t => onChange(right ? { rWeight: cleanWeight(t) } : { weight: cleanWeight(t) })}
                  done={set.done}
                  progress={progress}
                  keyboardType="decimal-pad"
                  label={`Set ${n} ${sideName}weight in pounds`}
                  onFocus={focusRow}
                  maxLength={6}
                />
                <Txt variant="sub" tone="muted" importantForAccessibility="no" accessibilityElementsHidden>×</Txt>
                <SetField
                  value={right ? set.rReps ?? '' : set.reps}
                  ghost={right ? set.reps || ghost.reps : ghost.reps}
                  unit="reps"
                  onChangeText={t => onChange(right ? { rReps: cleanReps(t) } : { reps: cleanReps(t) })}
                  done={set.done}
                  progress={progress}
                  keyboardType="number-pad"
                  label={`Set ${n} ${sideName}reps`}
                  inputRef={right ? undefined : repsRef}
                  onFocus={focusRow}
                  maxLength={3}
                />
              </View>
            );
          })}
        </View>

        <DoneCheck
          done={set.done}
          progress={progress}
          onPress={press}
          height={checkH}
          label={set.done ? `Set ${n} done` : `Log set ${n}`}
          hint={set.done ? 'Reopens the set for editing' : willFill ? 'Empty fields take the suggested numbers' : undefined}
        />
      </View>

      {hint && <Hint key={hint.tone} {...hint} />}

      {showRir && !set.done && (
        <Animated.View entering={listEnter} exiting={listExit}>
          <RirControl value={set.rir} onChange={rir => onChange({ rir })} onHelp={onRirHelp} />
        </Animated.View>
      )}
    </Animated.View>
  );
}

const useStyles = makeStyles(c => ({
  row: { gap: space.xs, paddingBottom: space.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: COL_GAP },

  link: { flexDirection: 'row', alignItems: 'center', gap: COL_GAP, minHeight: space.lg },
  linkCol: { width: SET_W, alignSelf: 'stretch', alignItems: 'center' },
  tick: { flex: 1, width: 2, borderRadius: 1, backgroundColor: c.meterOff },
  tickOn: { backgroundColor: c.meterOn },

  badge: {
    width: SET_W, minHeight: SET_W, borderRadius: radius.pill,
    backgroundColor: c.panelHi, alignItems: 'center', justifyContent: 'center',
  },
  sides: { flex: 1, gap: space.xs },
  sideLine: { flexDirection: 'row', alignItems: 'center', gap: COL_GAP },
  sideTag: { width: SIDE_W, textAlign: 'center' },

  field: { flex: 1, height: FIELD_H },
  fieldBox: { backgroundColor: c.panelHi, borderRadius: radius.md },
  unit: { position: 'absolute', left: 0, right: 0, bottom: space.xs, textAlign: 'center' },
  input: {
    ...type.num, color: c.text, textAlign: 'center',
    height: FIELD_H, paddingTop: 0, paddingBottom: UNIT_H, paddingHorizontal: space.xs,
  },

  check: {
    width: DONE_W, borderRadius: radius.pill, borderWidth: 1.5, borderColor: c.border,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  checkDone: { borderColor: c.accentBorder },
  checkFill: { backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },

  rest: {
    flexDirection: 'row', alignItems: 'center', gap: space.xs,
    minHeight: 28, paddingHorizontal: space.sm, borderRadius: radius.pill, backgroundColor: c.panelHi,
  },
  hint: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: SET_W + COL_GAP },

  rir: { gap: space.xs, paddingTop: space.xs },
  rirHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  rirHelp: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: minHit, paddingRight: space.sm },
}));
