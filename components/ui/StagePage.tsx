/**
 * A full page with a drawing at the top and its words against the button at the bottom:
 * Friends before you have any, Link Up, and every screen before you are in the app.
 * The drawing takes the room the words leave. It shrinks when there is less of it, and
 * goes away while the keyboard is open.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout, spring, useTheme } from '@/theme';
import { artScale } from './ArtPage';
import { ScreenHeader } from './Screen';
import { useReveal } from './useReveal';

/** The drawings were made on a screen this wide. */
const DRAWN_WIDTH = 393;
/** Smaller than this a drawing says nothing. */
const SMALLEST = 0.42;
/** A header and the space under it. */
const HEADER = 56;
/** An arrow without a title lines up with the words. */
const ALONE = 4;
/** The drawings were made on a screen this tall. */
const DRAWN_HEIGHT = 852;

/** Whether the on-screen keyboard is up. */
export function useTyping(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return open;
}

export interface StageArt {
  /** Drawn on a box 393 wide whose top is the bottom of the status bar. */
  drawing: ReactNode;
  /** Where the words start on that box. */
  end: number;
}

export function StagePage({ art, title, onBack, backLabel, right, children, lift = 0, footer, links }: {
  art?: StageArt;
  /** The name in the middle of the header. With `onBack` alone there is only the arrow. */
  title?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: ReactNode;
  children: ReactNode;
  /** Space kept between the words and the button, on a screen as tall as the drawn one. */
  lift?: number;
  footer?: ReactNode;
  /** Quieter ways on, under the button. They make room for the keyboard. */
  links?: ReactNode;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const typing = useTyping();
  /** Room above the words, from the bottom of the status bar. */
  const [room, setRoom] = useState<number | null>(null);

  // An arrow on its own stands next to the drawing; a title has the drawing under it
  const under = title ? HEADER : 0;
  const wide = artScale(width);
  const drawn = (art?.end ?? under + 1) - under;
  const fit = room === null ? wide : Math.min(wide, (room - under) / drawn);
  const shows = !!art && room !== null && fit >= SMALLEST;
  const spare = room === null ? 0 : Math.max(0, (room - under - drawn * fit) / 2);

  const placed = useSharedValue(false);
  const scale = useSharedValue(1);
  const drop = useSharedValue(0);
  const seen = useSharedValue(0);
  useEffect(() => {
    if (room === null) return;
    const size = Math.max(fit, SMALLEST);
    const top = under * (1 - size) + spare;
    if (!placed.get()) {
      placed.set(true);
      scale.set(size); drop.set(top); seen.set(shows ? 1 : 0);
      return;
    }
    scale.set(withSpring(size, spring.smooth));
    drop.set(withSpring(top, spring.smooth));
    seen.set(withSpring(shows ? 1 : 0, spring.snappy));
  }, [room, fit, spare, under, shows, placed, scale, drop, seen]);
  const canvas = useAnimatedStyle(() => ({ opacity: seen.get(), transform: [{ translateY: drop.get() }, { scale: scale.get() }] }));

  const scrolled = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(e => { scrolled.set(e.contentOffset.y); });
  const reveal = useReveal(() => scrolled.get());
  const topShade = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, scrolled.get() / 40)) }));
  const hasHeader = !!title || !!onBack;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <Animated.ScrollView
          {...reveal}
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top, paddingHorizontal: layout.screenPad, paddingBottom: 4 }}
        >
          <View style={{ flexGrow: 1, minHeight: hasHeader ? HEADER : 12 }} onLayout={e => setRoom(e.nativeEvent.layout.height)}>
            {art && (
              <Animated.View
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[styles.canvas, { height: art.end, left: (width - DRAWN_WIDTH) / 2 - layout.screenPad }, canvas]}
              >
                {art.drawing}
              </Animated.View>
            )}
          </View>
          {children}
          {lift > 0 && !typing && <View style={{ height: Math.max(0, Math.min(lift, lift - DRAWN_HEIGHT + height)) }} />}
        </Animated.ScrollView>
        {footer && (
          <View style={[styles.footer, { paddingBottom: typing ? 10 : Math.max(insets.bottom + 8, 16) }]}>
            {footer}
            {!typing && links}
          </View>
        )}
      </KeyboardAvoidingView>

      <Animated.View pointerEvents="none" style={[styles.topShade, { height: insets.top + (hasHeader ? HEADER + 20 : 16) }, topShade]} />
      {hasHeader && (
        <View pointerEvents="box-none" style={[styles.header, { top: insets.top, left: title ? 0 : ALONE }]}>
          <ScreenHeader title={title} onBack={onBack} backLabel={backLabel} right={right} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { position: 'absolute', top: 0, width: DRAWN_WIDTH, transformOrigin: 'top center' },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0, backgroundImage: 'linear-gradient(180deg, #000000 60%, rgba(0,0,0,0) 100%)' },
  header: { position: 'absolute', right: 0 },
  footer: { paddingTop: 10, paddingHorizontal: layout.dockPad },
});
