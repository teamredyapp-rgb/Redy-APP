/** Redy's own number pad: big keys right under the thumb, with the Log button on top of them. */

import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { layout, makeStyles, spring, useTheme } from '@/theme';

export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'delete'] as const;
export type Key = (typeof KEYS)[number];

/** What is in the field after a key. The first key after opening writes over what was there. */
export function press(value: string, key: Key, { over, point, max }: { over: boolean; point: boolean; max: number }): string {
  if (key === 'delete') return over ? '' : value.slice(0, -1);
  const before = over ? '' : value;
  if (key === '.') return !point || before.includes('.') ? before : `${before || '0'}.`;
  const next = before === '0' ? key : before + key;
  return next.length > max ? before : next;
}

export function Keypad({ onKey, point, children }: {
  onKey: (key: Key) => void;
  /** Weights have a point, reps don't. */
  point: boolean;
  children: ReactNode;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const { bottom } = useSafeAreaInsets();
  return (
    <Animated.View entering={SlideInDown.springify().duration(spring.smooth.duration).dampingRatio(1)} style={[s.dock, { paddingBottom: Math.max(bottom, 12) }]}>
      <View style={{ paddingTop: 10, paddingHorizontal: layout.dockPad, paddingBottom: 8 }}>{children}</View>
      <View style={s.keys}>
        {KEYS.map(key => {
          const plain = key === '.' || key === 'delete';
          if (key === '.' && !point) return <View key={key} style={s.slot} />;
          return (
            <View key={key} style={s.slot}>
              <PressableScale
                onPress={() => onKey(key)}
                haptic="select"
                accessibilityLabel={key === 'delete' ? 'Delete' : key === '.' ? 'Point' : key}
                style={[s.key, plain && { backgroundColor: 'transparent' }]}
              >
                {key === 'delete'
                  ? <Ionicons name="backspace-outline" size={32} color={c.text} />
                  : <Big size={30} maxFontSizeMultiplier={1.1}>{key}</Big>}
              </PressableScale>
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles(c => ({
  dock: { backgroundColor: c.panel },
  keys: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 4.5, paddingTop: 6.5 },
  slot: { width: '33.333%', padding: 3.5 },
  key: { height: 50, borderRadius: 12, backgroundColor: '#232328', alignItems: 'center', justifyContent: 'center' },
}));
