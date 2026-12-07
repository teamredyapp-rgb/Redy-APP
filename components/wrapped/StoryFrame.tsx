/**
 * The frame every Wrapped view sits in: safe area, the "Redy Wrapped" top row
 * with the close button, and swipe down anywhere to close. The drag follows the
 * finger and its speed carries into the closing (or settling) spring.
 *
 * The app has no gesture root above its routes, so the frame brings its own.
 */

import type { ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { IconButton, Txt } from '@/components/ui';
import { layout, makeStyles, space, spring } from '@/theme';

const CLOSE_DISTANCE = 120;
const CLOSE_VELOCITY = 900;

export function StoryFrame({
  label, onClose, onDragging, bars, actions, children, footer,
}: {
  /** Shown top left, e.g. "Redy Wrapped 2026". */
  label: string;
  onClose: () => void;
  /** Told when a swipe-down drag starts and ends, so the story can hold its timer. */
  onDragging?: (dragging: boolean) => void;
  /** Progress bars above the top row. */
  bars?: ReactNode;
  /** Extra buttons left of the close button. */
  actions?: ReactNode;
  children: ReactNode;
  /** Pinned at the bottom, outside the slide's tap zones. */
  footer?: ReactNode;
}) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const ty = useSharedValue(0);

  const swipeDown = Gesture.Pan()
    .activeOffsetY(18)
    .failOffsetX([-24, 24])
    .onStart(() => { if (onDragging) scheduleOnRN(onDragging, true); })
    .onChange((e) => { ty.set(Math.max(0, ty.get() + e.changeY)); })
    .onEnd((e) => {
      if (ty.get() > CLOSE_DISTANCE || e.velocityY > CLOSE_VELOCITY) {
        ty.set(withSpring(height, { ...spring.smooth, velocity: e.velocityY }));
        scheduleOnRN(onClose);
      } else {
        ty.set(withSpring(0, { ...spring.smooth, velocity: e.velocityY }));
      }
    })
    .onFinalize(() => { if (onDragging) scheduleOnRN(onDragging, false); });

  const moveStyle = useAnimatedStyle(() => ({ transform: [{ translateY: ty.get() }] }));

  return (
    <GestureHandlerRootView style={s.root}>
      <GestureDetector gesture={swipeDown}>
        <Animated.View
          style={[s.page, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.md }, moveStyle]}
        >
          {bars}
          <View style={s.topRow}>
            <Txt variant="label" tone="muted" style={s.label} numberOfLines={1}>{label}</Txt>
            {actions}
            <IconButton icon="close" label="Close Wrapped" onPress={onClose} />
          </View>
          <View style={s.body}>{children}</View>
          {footer}
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.bg },
  page: { flex: 1, backgroundColor: c.bg, paddingHorizontal: layout.screenPad },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm },
  label: { flex: 1 },
  body: { flex: 1 },
}));
