import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

export type ToastStatus = 'saving' | 'saved' | 'error' | null;

interface SaveToastProps {
  status:   ToastStatus;
  message?: string;
}

export function SaveToast({ status, message }: SaveToastProps) {
  const opacity = useSharedValue(0);
  const ty      = useSharedValue(6);

  useEffect(() => {
    if (!status) {
      opacity.value = withTiming(0, { duration: 180 });
      return;
    }
    // Slide in
    ty.value      = withTiming(0, { duration: 200 });
    opacity.value = withTiming(1, { duration: 200 });

    // Auto-dismiss after 2 s for terminal states
    if (status !== 'saving') {
      opacity.value = withSequence(
        withTiming(1, { duration: 200 }),
        withDelay(1800, withTiming(0, { duration: 300 })),
      );
      ty.value = withSequence(
        withTiming(0,  { duration: 200 }),
        withDelay(1800, withTiming(6, { duration: 300 })),
      );
    }
  }, [status]);

  const animStyle = useAnimatedStyle(() => ({
    opacity:   opacity.value,
    transform: [{ translateY: ty.value }],
  }));

  if (!status) return null;

  const isError  = status === 'error';
  const isSaving = status === 'saving';

  const color: string = isError ? '#ef4444' : isSaving ? '#4a90e2' : '#3ecf8e';
  const icon = isError
    ? 'alert-circle-outline'
    : isSaving
    ? 'cloud-upload-outline'
    : 'checkmark-circle-outline';
  const text = message
    ?? (isError ? 'Failed to save' : isSaving ? 'Saving…' : 'Saved');

  return (
    <Animated.View style={[
      st.toast,
      { borderColor: color + '45', backgroundColor: color + '18' },
      animStyle,
    ]}>
      <Ionicons name={icon} size={15} color={color} />
      <Text style={[st.text, { color }]}>{text}</Text>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 20, borderWidth: 1,
    alignSelf: 'center',
  },
  text: { fontSize: 13, fontWeight: '600' },
});
