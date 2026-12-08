/**
 * The shared Button look without its built-in haptic. Starting a workout
 * (useWorkoutLauncher) and the account gate (requireAccount) already give their
 * own feedback, so the shared Button would fire two haptics at once.
 */

import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Text, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale, type IconName } from '@/components/ui';
import { layout, radius, space, type, useTheme, type Haptic } from '@/theme';

export function ActionButton({
  label, onPress, variant = 'primary', size = 'lg', icon, haptic, loading, disabled, style,
  accessibilityLabel, accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  size?: 'lg' | 'md';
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
  const bg = variant === 'primary' ? c.accent : variant === 'secondary' ? c.panelHi : 'transparent';
  const fg = variant === 'primary' ? c.onAccent : variant === 'danger' ? c.danger : c.text;
  const borderColor =
    variant === 'primary' ? c.accentBorder
    : variant === 'outline' ? c.border
    : variant === 'danger' ? c.danger
    : 'transparent';
  return (
    <PressableScale
      onPress={onPress}
      haptic={haptic}
      disabled={disabled || loading}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      style={[{
        height: size === 'lg' ? layout.buttonLg : layout.buttonMd,
        borderRadius: radius.md,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.sm,
        paddingHorizontal: space.lg,
        opacity: disabled ? 0.45 : 1,
      }, style]}
    >
      {loading
        ? <ActivityIndicator size="small" color={fg} />
        : <>
            {icon && <Ionicons name={icon} size={20} color={fg} />}
            <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[type.bodyStrong, { color: fg }]}>{label}</Text>
          </>}
    </PressableScale>
  );
}
