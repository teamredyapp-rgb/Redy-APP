/**
 * The shared Button look without its built-in haptic. Starting a workout
 * (useWorkoutLauncher) and the account gate (requireAccount) already give their
 * own feedback, so the shared Button would fire two haptics at once.
 */

import { Icon } from '@/components/ui/Icon';
import { ActivityIndicator, Text, type StyleProp, type ViewStyle } from 'react-native';

import { buttonLook, PressableScale, type ButtonSize, type ButtonVariant, type IconName } from '@/components/ui';
import { useTheme, type Haptic } from '@/theme';

export function ActionButton({
  label, onPress, variant = 'primary', size = 'lg', icon, haptic, loading, disabled, style,
  accessibilityLabel, accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  /** Only when nothing the button calls gives feedback of its own. */
  haptic?: Haptic;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const { c } = useTheme();
  const look = buttonLook(c, variant, size);
  return (
    <PressableScale
      onPress={onPress}
      haptic={haptic}
      disabled={disabled || loading}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      style={[look.box, disabled && { opacity: 0.45 }, style]}
    >
      {loading
        ? <ActivityIndicator size="small" color={look.fg} />
        : <>
            {icon && <Icon name={icon} size={look.iconSize} color={look.fg} />}
            <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={look.label}>{label}</Text>
          </>}
    </PressableScale>
  );
}
