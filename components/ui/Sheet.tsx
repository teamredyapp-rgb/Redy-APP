/**
 * Bottom sheet for a sub-task that should not pull the user off their screen.
 * Title at the top, close (or back) on the left, drag the header down or tap
 * outside to dismiss. Opens and closes on a spring and carries the finger's
 * speed when a drag ends.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { radius, space, spring, useTheme } from '@/theme';
import { IconButton, Txt } from './index';

export const CLOSE_MS = 320;

export function Sheet({
  visible, onClose, title, titleLines = 1, onBack, children, footer,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  titleLines?: number;
  /** When set, the left button is a back arrow that calls this instead of closing. */
  onBack?: () => void;
  children: ReactNode;
  /** Pinned under the scrolling content (usually the sheet's main button). */
  footer?: ReactNode;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const ty = useSharedValue(height);

  // Mount as soon as it is asked to open; unmounting waits for the close animation below.
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      ty.set(withSpring(0, spring.smooth));
      return;
    }
    ty.set(withSpring(height, spring.smooth));
    const t = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => clearTimeout(t);
  }, [visible, mounted, height, ty]);

  const drag = Gesture.Pan()
    .onChange((e) => { ty.set(Math.max(0, ty.get() + e.changeY)); })
    .onEnd((e) => {
      if (ty.get() > 110 || e.velocityY > 900) {
        ty.set(withSpring(height, { ...spring.smooth, velocity: e.velocityY }));
        scheduleOnRN(onClose);
      } else {
        ty.set(withSpring(0, { ...spring.smooth, velocity: e.velocityY }));
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: ty.get() }] }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: interpolate(ty.get(), [0, height], [1, 0], 'clamp') }));

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onBack ?? onClose} statusBarTranslucent>
      <GestureHandlerRootView style={styles.fill}>
        <KeyboardDoneBar />
        <Animated.View style={[styles.fill, { backgroundColor: c.scrim }, scrimStyle]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        </Animated.View>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.dock}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[styles.sheet, {
              backgroundColor: c.panel,
              borderColor: c.line,
              maxHeight: height - insets.top - space.xxl,
              paddingBottom: Math.max(insets.bottom, space.lg),
            }, sheetStyle]}
          >
            <GestureDetector gesture={drag}>
              <View>
                <View style={[styles.handle, { backgroundColor: c.border }]} />
                <View style={styles.header}>
                  <IconButton
                    icon={onBack ? 'chevron-back' : 'close'}
                    label={onBack ? 'Go back' : 'Close'}
                    onPress={onBack ?? onClose}
                  />
                  <Txt variant="heading" numberOfLines={titleLines} style={styles.title} accessibilityRole="header">{title}</Txt>
                  <View style={styles.headerSpacer} />
                </View>
              </View>
            </GestureDetector>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
            >
              {children}
            </ScrollView>
            {footer && <View style={styles.footer}>{footer}</View>}
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill },
  dock: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.lg + 6,
    borderTopRightRadius: radius.lg + 6,
    borderTopWidth: 1,
    paddingHorizontal: space.xl,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  title: { flex: 1, textAlign: 'center' },
  headerSpacer: { width: 44 },
  body: { paddingBottom: space.md },
  footer: { paddingTop: space.md },
});
