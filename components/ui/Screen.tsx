/**
 * Screen scaffolding shared by every screen: the background and safe area,
 * the two header styles, and the empty / loading / error states.
 */

import { Icon } from '@/components/ui/Icon';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { layout, minHit, space, useTheme } from '@/theme';
import { Button, IconButton, SectionLabel, Txt, type IconName } from './index';

/** Full-screen themed background with safe-area padding. Tab screens keep the default edges. */
export function Screen({
  children, edges = ['top', 'left', 'right'], style,
}: { children: ReactNode; edges?: readonly Edge[]; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaView edges={edges} style={[{ flex: 1 }, style]}>{children}</SafeAreaView>
    </View>
  );
}

/** A list that runs to the bottom edge fades out under the home bar. */
export function BottomShade() {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute', bottom: 0, left: 0, right: 0, height: insets.bottom + 46,
        backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, #000000 72%)',
      }}
    />
  );
}

/** Header for a tab's root screen: small label, large title, actions on the right. */
export function TabHeader({ title, label, right }: { title: string; label?: string; right?: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 54,
        paddingHorizontal: layout.screenPad, paddingTop: space.xs, paddingBottom: space.md,
      }}
    >
      <View style={{ flex: 1, gap: space.xs }}>
        {!!label && <SectionLabel>{label}</SectionLabel>}
        <Txt variant="display" accessibilityRole="header" numberOfLines={1}>{title}</Txt>
      </View>
      {right}
    </View>
  );
}

/** Header for a pushed screen: back on the left, centred title, one optional action on the right. */
export function ScreenHeader({
  title, onBack, right, backLabel,
}: { title?: string; onBack?: () => void; right?: ReactNode; backLabel?: string }) {
  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', gap: space.sm,
        paddingHorizontal: 14, paddingTop: 2, paddingBottom: 10,
      }}
    >
      <IconButton icon="chevron-back" label={backLabel ?? 'Go back'} onPress={onBack ?? (() => router.back())} />
      <Txt variant="nav" numberOfLines={1} accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
        {title ?? ''}
      </Txt>
      <View style={{ minWidth: minHit, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

/**
 * First-run or nothing-here state: what this space is for, one line of help and
 * one clear action. Never an apology.
 */
export function EmptyState({
  icon, title, body, actionLabel, onAction, actionIcon, style,
}: {
  icon: IconName; title: string; body?: string;
  actionLabel?: string; onAction?: () => void; actionIcon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <View style={[{ alignItems: 'center', gap: space.sm, paddingVertical: space.xl, paddingHorizontal: space.lg }, style]}>
      <View
        style={{
          width: 56, height: 56, borderRadius: 28,
          backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.panelHiBorder,
          alignItems: 'center', justifyContent: 'center', marginBottom: space.xs,
        }}
      >
        <Icon name={icon} size={26} color={c.text} />
      </View>
      <Txt variant="heading" style={{ textAlign: 'center' }}>{title}</Txt>
      {!!body && <Txt variant="sub" tone="muted" style={{ textAlign: 'center' }}>{body}</Txt>}
      {!!actionLabel && !!onAction && (
        <Button label={actionLabel} icon={actionIcon} onPress={onAction} variant="secondary" size="md" style={{ marginTop: space.sm, alignSelf: 'center' }} />
      )}
    </View>
  );
}

/** Quiet loading state, used instead of showing zeros while data is on its way. */
export function LoadingState({ label = 'Loading…', style }: { label?: string; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={[{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }, style]}
    >
      <ActivityIndicator color={c.accentFg} />
      <Txt variant="sub" tone="muted">{label}</Txt>
    </View>
  );
}

/** Says what went wrong in plain words and offers the way out. */
export function ErrorState({
  title = "Couldn't load this", body = 'Check your connection, then try again.', onRetry, style,
}: { title?: string; body?: string; onRetry?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <EmptyState
      icon="cloud-offline-outline"
      title={title}
      body={body}
      actionLabel={onRetry ? 'Try again' : undefined}
      actionIcon="refresh"
      onAction={onRetry}
      style={style}
    />
  );
}
