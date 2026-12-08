/**
 * Segmented control. Every segment is a full-height tap target; the selected
 * one is lime-filled with bolder dark text, and the fill slides between them.
 */

import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptic, makeStyles, minHit, radius, spring } from '@/theme';
import { PressableScale, Txt } from './index';

const PAD = 4;

export function Segmented<T extends string>({ options, value, onChange, label, labels }: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  /** Read by screen readers, e.g. "Time range". */
  label: string;
  /** Text shown for each option when it differs from the value. */
  labels?: Partial<Record<T, string>>;
}) {
  const s = useStyles();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.indexOf(value));
  const pos = useSharedValue(index);
  useEffect(() => { pos.set(withSpring(index, spring.snappy)); }, [index, pos]);

  const segW = width > 0 ? (width - PAD * 2) / options.length : 0;
  const indicator = useAnimatedStyle(() => ({
    width: segW,
    transform: [{ translateX: pos.get() * segW }],
  }));

  return (
    <View
      style={s.track}
      accessibilityRole="tablist"
      accessibilityLabel={label}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
    >
      {segW > 0 && <Animated.View style={[s.indicator, indicator]} pointerEvents="none" />}
      {options.map(opt => {
        const selected = opt === value;
        const text = labels?.[opt] ?? opt;
        return (
          <PressableScale
            key={opt}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={text}
            onPress={() => {
              if (selected) return;
              haptic('select');
              onChange(opt);
            }}
            style={s.segment}
          >
            <Txt variant={selected ? 'subStrong' : 'sub'} tone={selected ? 'onAccent' : 'muted'} numberOfLines={1}>
              {text}
            </Txt>
          </PressableScale>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  track: { flexDirection: 'row', padding: PAD, borderRadius: radius.md, backgroundColor: c.panel },
  indicator: {
    position: 'absolute', top: PAD, left: PAD, height: minHit,
    borderRadius: radius.sm, backgroundColor: c.accent, borderWidth: 1, borderColor: c.accentBorder,
  },
  segment: { flex: 1, height: minHit, alignItems: 'center', justifyContent: 'center' },
}));
