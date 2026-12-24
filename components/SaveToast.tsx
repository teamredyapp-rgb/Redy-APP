import { Icon } from '@/components/ui/Icon';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Txt, toneColor, type Tone } from '@/components/ui';
import { radius, space, spring, useTheme } from '@/theme';

export type ToastStatus = 'saving' | 'saved' | 'error' | null;

interface SaveToastProps {
  status:   ToastStatus;
  message?: string;
}

/** Small inline status after a save: saving, saved or failed. */
export function SaveToast({ status, message }: SaveToastProps) {
  const { c } = useTheme();
  const opacity = useSharedValue(0);
  const ty      = useSharedValue(6);

  useEffect(() => {
    if (!status) {
      opacity.set(withTiming(0, { duration: 180 }));
      return;
    }
    ty.set(withSpring(0, spring.snappy));
    // Terminal states dismiss themselves after about 2 s
    opacity.set(status === 'saving'
      ? withTiming(1, { duration: 200 })
      : withSequence(withTiming(1, { duration: 200 }), withDelay(1800, withTiming(0, { duration: 300 }))));
  }, [status, opacity, ty]);

  const animStyle = useAnimatedStyle(() => ({
    opacity:   opacity.get(),
    transform: [{ translateY: ty.get() }],
  }));

  if (!status) return null;

  const tone: Tone = status === 'error' ? 'danger' : status === 'saving' ? 'muted' : 'accent';
  const icon =
    status === 'error' ? 'alert-circle-outline'
    : status === 'saving' ? 'cloud-upload-outline'
    : 'checkmark-circle-outline';
  const text = message
    ?? (status === 'error' ? "Couldn't save. Try again." : status === 'saving' ? 'Saving…' : 'Saved');

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[st.toast, { borderColor: c.panelHiBorder, backgroundColor: c.panelHi }, animStyle]}
    >
      <Icon name={icon} size={18} color={toneColor(c, tone)} />
      <Txt variant="subStrong" tone={tone}>{text}</Txt>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    paddingHorizontal: space.lg, paddingVertical: space.sm,
    borderRadius: radius.pill, borderWidth: 1.5,
    alignSelf: 'center',
  },
});
