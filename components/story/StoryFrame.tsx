/**
 * The frame every story sits in, Wrapped and a friend's workout: the slide from edge to
 * edge, the bars and a row with a name and the close button on top of it, and swipe down
 * anywhere to close. The drag follows the finger and its speed carries into the closing (or
 * settling) spring.
 *
 * The app has no gesture root above its routes, so the frame brings its own.
 */

import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon, PressableScale, Txt } from '@/components/ui';
import { layout, makeStyles, minHit, spring, useTheme } from '@/theme';

const CLOSE_DISTANCE = 120;
const CLOSE_VELOCITY = 900;

export function StoryFrame({
  label, note, closeLabel = 'Close', onClose, onDragging, bars, filled, children, footer,
}: {
  /** Shown top left, e.g. "Redy Wrapped 2026". */
  label: string;
  /** Something quiet after it, e.g. "2 h ago". */
  note?: string;
  closeLabel?: string;
  onClose: () => void;
  /** Told when a swipe-down drag starts and ends, so the story can hold its timer. */
  onDragging?: (dragging: boolean) => void;
  /** Progress bars above the top row. */
  bars?: ReactNode;
  /** The slide is one bright colour, so what is on top of it turns black. */
  filled?: boolean;
  /** Covers the whole frame, behind the bars and the top row. */
  children: ReactNode;
  /** Pinned at the bottom, outside the slide's tap zones. */
  footer?: ReactNode;
}) {
  const { c } = useTheme();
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
      <StatusBar style={filled ? 'dark' : 'light'} />
      <GestureDetector gesture={swipeDown}>
        <Animated.View style={[s.root, moveStyle]}>
          <View style={{ flex: 1 }}>{children}</View>
          {!!footer && <View style={[s.footer, { paddingBottom: Math.max(insets.bottom + 9, 16) }]}>{footer}</View>}
          <View pointerEvents="box-none" style={[s.top, { paddingTop: insets.top + 4 }]}>
            {bars}
            <View pointerEvents="box-none" style={s.topRow}>
              <Txt variant="label" maxFontSizeMultiplier={1.3} numberOfLines={1} style={[{ flex: 1 }, filled && { color: c.onAccent }]}>
                {label}{!!note && <Txt variant="label" tone="soft">{`  ${note}`}</Txt>}
              </Txt>
              <PressableScale onPress={onClose} accessibilityLabel={closeLabel} style={[s.close, filled && s.closeFilled]}>
                <Icon name="close" size={22} color={c.text} />
              </PressableScale>
            </View>
          </View>
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.bg },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  topRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 8, paddingLeft: layout.screenPad, paddingRight: 14 },
  close: {
    width: minHit, height: minHit, borderRadius: minHit / 2, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.panelHiBorder,
  },
  closeFilled: { backgroundColor: c.onAccent, borderColor: c.onAccent },
  footer: { paddingTop: 10, paddingHorizontal: layout.dockPad, gap: 10 },
}));
