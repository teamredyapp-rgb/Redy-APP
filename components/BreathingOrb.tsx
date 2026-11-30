import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

export function BreathingOrb({ color = '#4a90e2', size = 130 }: {
  color?: string;
  size?:  number;
}) {
  const s1 = useSharedValue(1);
  const s2 = useSharedValue(1);
  const s3 = useSharedValue(1);

  useEffect(() => {
    const dur  = 2600;
    const ease = Easing.inOut(Easing.ease);
    s1.value = withRepeat(withSequence(withTiming(1.14, { duration: dur, easing: ease }), withTiming(1, { duration: dur, easing: ease })), -1, false);
    s2.value = withDelay(380, withRepeat(withSequence(withTiming(1.30, { duration: dur, easing: ease }), withTiming(1, { duration: dur, easing: ease })), -1, false));
    s3.value = withDelay(760, withRepeat(withSequence(withTiming(1.50, { duration: dur, easing: ease }), withTiming(1, { duration: dur, easing: ease })), -1, false));
  }, []);

  const a1 = useAnimatedStyle(() => ({ transform: [{ scale: s1.value }] }));
  const a2 = useAnimatedStyle(() => ({ transform: [{ scale: s2.value }] }));
  const a3 = useAnimatedStyle(() => ({ transform: [{ scale: s3.value }] }));
  const container = size * 2.6;

  return (
    <View style={{ width: container, height: container, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, a3]}>
        <View style={[styles.ring, { width: size * 2.2, height: size * 2.2, borderRadius: size * 1.1, backgroundColor: color, opacity: 0.07 }]} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, a2]}>
        <View style={[styles.ring, { width: size * 1.6, height: size * 1.6, borderRadius: size * 0.8, backgroundColor: color, opacity: 0.16 }]} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, a1]}>
        <View style={[styles.ring, { width: size * 1.2, height: size * 1.2, borderRadius: size * 0.6, backgroundColor: color, opacity: 0.35 }]} />
      </Animated.View>
      <View style={[styles.ring, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  ring:   {},
});
