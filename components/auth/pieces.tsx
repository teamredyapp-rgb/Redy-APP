/**
 * Small building blocks of the sign-in screens: the Redy mark, the screen
 * heading, text links, the one-line notice above the main button and the
 * "Resend in 42 s" row.
 */

import { Ionicons } from '@expo/vector-icons';
import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { PressableScale, Txt, toneColor, type IconName } from '@/components/ui';
import { VoltOrb } from '@/components/VoltOrb';
import { minHit, space, useTheme } from '@/theme';
import { fadeIn, fadeOut, settle } from './motion';

const ORB = 56;

/** The still Redy orb next to the wordmark, with an optional line under it. */
export function Brand({ tagline }: { tagline?: string }) {
  return (
    <View style={styles.brand}>
      <View style={styles.brandRow} accessible accessibilityRole="header" accessibilityLabel="Redy">
        {/* The orb draws inside an 8 pt margin; pull it left so the dots line up with the text */}
        <View style={styles.orb}><VoltOrb size={ORB} progress={1} accessibilityLabel="Redy" /></View>
        <Txt variant="display">Redy</Txt>
      </View>
      {!!tagline && <Txt variant="sub" tone="muted">{tagline}</Txt>}
    </View>
  );
}

/** Screen title and one line of help. Fades in again whenever the title changes. */
export function AuthHeading({ title, body }: { title: string; body?: ReactNode }) {
  return (
    <Animated.View key={title} entering={fadeIn} style={styles.heading}>
      <Txt variant="title" accessibilityRole="header">{title}</Txt>
      {body != null && <Txt variant="body" tone="muted">{body}</Txt>}
    </Animated.View>
  );
}

/**
 * A tappable line of text with a full-height touch target. Accent for actions
 * that belong to the form, plain text for ways out of it.
 */
export function TextLink({
  label, onPress, tone = 'accent', icon, accessibilityLabel, style,
}: {
  label: string;
  onPress: () => void;
  tone?: 'accent' | 'text';
  icon?: IconName;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityLabel={accessibilityLabel ?? label} style={[styles.link, style]}>
      <Txt variant="subStrong" tone={tone}>{label}</Txt>
      {icon && <Ionicons name={icon} size={20} color={toneColor(c, tone)} />}
    </PressableScale>
  );
}

/**
 * One short message above the main button: an error, or a quiet "done".
 * Animates in and out and is read out by screen readers when it appears.
 */
export function FormNotice({
  message, tone = 'danger', children,
}: { message: string; tone?: 'danger' | 'accent'; children?: ReactNode }) {
  const { c } = useTheme();
  // Android reads the live region; iOS needs an explicit announcement
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  return (
    <Animated.View
      entering={fadeIn}
      exiting={fadeOut}
      layout={settle}
      accessibilityLiveRegion="polite"
      style={styles.notice}
    >
      <Ionicons
        name={tone === 'danger' ? 'alert-circle-outline' : 'checkmark-circle-outline'}
        size={20}
        color={tone === 'danger' ? c.danger : c.accentFg}
        style={styles.noticeIcon}
      />
      <View style={styles.fill}>
        <Txt variant="sub" tone={tone === 'danger' ? 'danger' : 'text'}>{message}</Txt>
        {children}
      </View>
    </Animated.View>
  );
}

/**
 * "Didn't get it? Resend". While the cooldown runs it shows the seconds left
 * as plain text, so it never looks tappable when it isn't.
 */
export function ResendRow({
  hint, label = 'Resend', countdown, busy, onPress,
}: { hint?: string; label?: string; countdown: number; busy: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const state = busy ? 'busy' : countdown > 0 ? 'wait' : 'ready';
  return (
    <View style={styles.resendRow}>
      {!!hint && <Txt variant="sub" tone="muted">{hint}</Txt>}
      <Animated.View key={state} entering={fadeIn} style={styles.resendSlot}>
        {state === 'busy' ? (
          <ActivityIndicator size="small" color={c.accentFg} accessibilityLabel="Sending" />
        ) : state === 'wait' ? (
          <Txt variant="sub" tone="muted">
            {label} in <Txt variant="numSm" tone="muted">{countdown}</Txt> s
          </Txt>
        ) : (
          <TextLink label={label} onPress={onPress} />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  brand: { gap: space.xs },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  orb: { marginLeft: -8 },
  heading: { gap: space.sm },
  link: {
    minHeight: minHit, minWidth: minHit,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs,
  },
  notice: { flexDirection: 'row', gap: space.sm, paddingBottom: space.md },
  noticeIcon: { marginTop: 1 },
  resendRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.xs },
  resendSlot: { minHeight: minHit, justifyContent: 'center' },
});
