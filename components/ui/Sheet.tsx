/**
 * Bottom sheet for a sub-task that should not pull the user off their screen.
 * Title on the left, close on the right (or back, before the title). Drag the
 * header down or tap outside to dismiss. Opens and closes on a spring and carries the finger's
 * speed when a drag ends.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { layout, radius, space, spring, type, useTheme } from '@/theme';
import { BigName } from './figures';
import { IconButton, Txt } from './index';

export const CLOSE_MS = 320;
/** The grab bar is lighter than any line inside the sheet, so it reads as something to hold. */
const HANDLE = '#45454D';
/** A name this long could need a third line, so it is cut off instead. */
const LONG_TITLE = 32;

export function Sheet({
  visible, onClose, title, titleLines = 2, sub, onBack, action, children, footer,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  titleLines?: number;
  /** A line or two right under the title. */
  sub?: string;
  /** When set, a back arrow before the title calls this, in place of the close button. */
  onBack?: () => void;
  /** A round button before the close button. */
  action?: ReactNode;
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
              backgroundColor: c.sheet,
              boxShadow: c.sheetEdge,
              maxHeight: height - insets.top - space.md,
              paddingBottom: Math.max(insets.bottom, space.lg),
            }, sheetStyle]}
          >
            <GestureDetector gesture={drag}>
              <View>
                <View style={[styles.handle, { backgroundColor: HANDLE }]} />
                <View style={[styles.header, !!sub && { paddingBottom: 0 }]}>
                  {onBack && <IconButton icon="chevron-back" label="Go back" onPress={onBack} />}
                  <View style={styles.title}>
                    {title.length > LONG_TITLE || titleLines === 1
                      ? <Txt variant="sheet" numberOfLines={titleLines} accessibilityRole="header">{title}</Txt>
                      : <BigName size={type.sheet.fontSize}>{title}</BigName>}
                  </View>
                  {!!action && <View style={styles.action}>{action}</View>}
                  {!onBack && <IconButton icon="close" label="Close" onPress={onClose} />}
                </View>
                {!!sub && <Txt tone="muted" numberOfLines={2} style={styles.sub}>{sub}</Txt>}
              </View>
            </GestureDetector>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.list}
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
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: layout.screenPad,
  },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 10, marginBottom: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44, paddingBottom: space.sm },
  title: { flex: 1 },
  action: { marginRight: space.sm - space.md },
  sub: { fontSize: 16, lineHeight: 20, marginTop: 4, marginBottom: 8 },
  // As wide as the sheet, so a ruler can reach its edges
  list: { marginHorizontal: -layout.screenPad },
  body: { paddingHorizontal: layout.screenPad },
  footer: { paddingTop: 14, marginHorizontal: layout.dockPad - layout.screenPad },
});
