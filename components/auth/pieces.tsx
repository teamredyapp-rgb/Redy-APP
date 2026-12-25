/**
 * Small building blocks of the sign-in screens: underlined links, the one-line
 * notice above the main button and the "Send again in 0:42" row.
 */

import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, PressableScale, Txt } from '@/components/ui';
import { font, minHit, space, useTheme } from '@/theme';
import { fadeIn, fadeOut, settle } from './motion';

/** An underlined line of text with a full-height touch target. */
export function TextLink({
  label, onPress, accessibilityLabel, style,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityLabel={accessibilityLabel ?? label} style={[styles.link, style]}>
      {/* A line of its own, because a phone draws an underline too close to the letters */}
      <View style={[styles.underline, { borderBottomColor: c.text }]}>
        <Text maxFontSizeMultiplier={1.6} style={[styles.linkText, { color: c.text }]}>{label}</Text>
      </View>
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
      <Icon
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

/** 42 is "0:42". */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * "Nothing there? Send again". While the cooldown runs it shows the time left
 * as plain text, so it never looks tappable when it isn't. With a `hint` it is
 * a row under a hairline.
 */
export function ResendRow({
  hint, label = 'Send again', countdown, busy, onPress,
}: { hint?: string; label?: string; countdown: number; busy: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const state = busy ? 'busy' : countdown > 0 ? 'wait' : 'ready';
  return (
    <View style={hint ? [styles.resendRow, { borderTopColor: c.meterOff }] : undefined}>
      {!!hint && <Txt tone="soft" style={styles.resendText}>{hint}</Txt>}
      <Animated.View key={state} entering={fadeIn} style={styles.resendSlot}>
        {state === 'busy' ? (
          <ActivityIndicator size="small" color={c.accentFg} accessibilityLabel="Sending" />
        ) : state === 'wait' ? (
          <Txt variant="numSm" tone="muted" style={styles.resendText}>{label} in {clock(countdown)}</Txt>
        ) : (
          <TextLink label={label} onPress={onPress} style={styles.start} />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  link: { minHeight: minHit, minWidth: minHit, alignItems: 'center', justifyContent: 'center' },
  underline: { borderBottomWidth: 2, marginTop: 2 },
  linkText: { fontFamily: font.bold, fontSize: 16, lineHeight: 18 },
  notice: { flexDirection: 'row', gap: space.sm, paddingBottom: space.md, paddingHorizontal: 6 },
  noticeIcon: { marginTop: 1 },
  resendRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md,
    marginTop: 24, borderTopWidth: 1,
  },
  resendText: { fontSize: 16, lineHeight: 22 },
  resendSlot: { minHeight: minHit, justifyContent: 'center' },
});
