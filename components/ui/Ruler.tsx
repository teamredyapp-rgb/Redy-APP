/** A ruler to slide a weight on. What is behind the needle is lime, what is ahead is grey. */

import { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDecay, withSpring, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { bigType, haptic, spring, useTheme } from '@/theme';

/** Points from one mark to the next. A mark is a tenth, and every tenth mark is a whole one. */
const MARK = 11;
const WHOLE = 10;
const HEIGHT = 74;
/** Marks passed faster than this share one buzz. */
const BUZZ_GAP_MS = 45;

const BEHIND = { whole: '#C6FF3D', small: '#6E8F22' };
const AHEAD = { whole: '#8E8E96', small: '#3A3A42' };

/** The marks from one whole number up to the next. */
const Marks = memo(function Marks({ from, tone }: { from: number; tone: typeof BEHIND }) {
  return (
    <View style={[styles.marks, { left: from * WHOLE * MARK }]}>
      {Array.from({ length: WHOLE }, (_, i) => (
        <View key={i} style={[styles.mark, { left: i * MARK, height: i ? 18 : 32, backgroundColor: i ? tone.small : tone.whole }]} />
      ))}
      <Text maxFontSizeMultiplier={1.2} style={styles.number}>{from}</Text>
    </View>
  );
});

function Strip({ wholes, tone, position, zero }: {
  wholes: readonly number[];
  tone: typeof BEHIND;
  position: SharedValue<number>;
  /** Where the needle is, from the strip's own left edge. */
  zero: number;
}) {
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: zero - position.get() * MARK }] }));
  return <Animated.View style={[styles.strip, slide]}>{wholes.map(n => <Marks key={n} from={n} tone={tone} />)}</Animated.View>;
}

/** `value`, `min` and `max` are in tenths: 1762 is 176.2. */
export function Ruler({ value, min, max, onChange, label, valueText }: {
  value: number; min: number; max: number; onChange: (tenths: number) => void; label: string; valueText: string;
}) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const [near, setNear] = useState(Math.floor(value / WHOLE));
  const position = useSharedValue(value);
  const sliding = useSharedValue(false);
  const lastBuzz = useRef(0);
  /** The last value this ruler knows of, so its own change isn't played back to it. */
  const known = useRef(value);

  const report = (tenths: number) => {
    known.current = tenths;
    if (Date.now() - lastBuzz.current > BUZZ_GAP_MS) { lastBuzz.current = Date.now(); haptic('select'); }
    onChange(tenths);
  };

  // Typed, or set from outside: slide there, or jump when it is far
  useEffect(() => {
    if (known.current === value) return;
    const far = Math.abs(known.current - value) > 5 * WHOLE;
    known.current = value;
    sliding.set(false);
    position.set(far ? value : withSpring(value, spring.smooth));
  }, [value, position, sliding]);

  useAnimatedReaction(() => Math.round(position.get()), (now, before) => {
    if (before !== null && now !== before && sliding.get()) scheduleOnRN(report, now);
  });
  useAnimatedReaction(() => Math.floor(position.get() / WHOLE), (now, before) => {
    if (now !== before) scheduleOnRN(setNear, now);
  });

  const pan = Gesture.Pan()
    .activeOffsetX([-4, 4])
    .failOffsetY([-14, 14])
    .onStart(() => { cancelAnimation(position); sliding.set(true); })
    .onChange(e => { position.set(Math.min(max, Math.max(min, position.get() - e.changeX / MARK))); })
    .onEnd(e => {
      position.set(withDecay({ velocity: -e.velocityX / MARK, deceleration: 0.994, clamp: [min, max] }, done => {
        if (done) position.set(withSpring(Math.round(position.get()), spring.snappy));
      }));
    });

  const reach = Math.ceil(width / 2 / (MARK * WHOLE)) + 1;
  const wholes: number[] = [];
  for (let n = near - reach; n <= near + reach; n++) if (n * WHOLE >= min && n * WHOLE <= max) wholes.push(n);

  return (
    <GestureDetector gesture={pan}>
      <View
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: valueText }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => onChange(Math.min(max, Math.max(min, value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}
        style={styles.ruler}
      >
        {width > 0 && (
          <>
            <View pointerEvents="none" style={[styles.half, { left: 0, width: width / 2 }]}>
              <Strip wholes={wholes} tone={BEHIND} position={position} zero={width / 2} />
            </View>
            <View pointerEvents="none" style={[styles.half, { left: width / 2, width: width / 2 }]}>
              <Strip wholes={wholes} tone={AHEAD} position={position} zero={0} />
            </View>
            <View pointerEvents="none" style={[styles.needle, { left: width / 2 - 1.5, backgroundColor: c.accent }]} />
          </>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  ruler: { height: HEIGHT, overflow: 'hidden' },
  half: { position: 'absolute', top: 0, bottom: 0, overflow: 'hidden' },
  strip: { position: 'absolute', top: 0, left: 0, height: HEIGHT },
  marks: { position: 'absolute', top: 0, height: HEIGHT },
  mark: { position: 'absolute', top: 8, width: 1 },
  number: { ...bigType(19), position: 'absolute', top: 52, left: -30, width: 60, textAlign: 'center', color: '#8E8E96' },
  needle: { position: 'absolute', top: 0, width: 3, height: 46, borderRadius: 2 },
});
