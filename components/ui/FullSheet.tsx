/**
 * A full-screen page over a tab, with the body as its background: an opened
 * workout card, a finished workout. The picture belongs to the page, so it
 * scrolls away under the words; the round buttons stay where they are.
 */

import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BodyArt } from '@/components/BodyArt';
import type { BodyLook } from '@/lib/muscles';
import { layout, useTheme } from '@/theme';
import { IconButton } from './index';

/** The pictures were drawn on a screen this wide. */
const DRAWN_WIDTH = 393;

export interface PageArt {
  look: BodyLook;
  /** Width and top edge of the picture on the drawn screen. */
  width: number;
  top: number;
  /** Where the picture starts to darken, is mostly dark, and is black: shares of the screen's height. */
  fade: readonly [number, number, number];
  dark: number;
}

export function FullSheet({ visible, onClose, closeLabel = 'Close', art, actions, children, footer, fromTop, toBottom }: {
  visible: boolean;
  onClose: () => void;
  closeLabel?: string;
  art: PageArt;
  /** Round buttons on the right of the close button. */
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Space between the round buttons and the words, on the drawn screen. */
  fromTop: number;
  /** A short page sits against the footer instead of under the buttons. */
  toBottom?: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const k = Math.min(width / DRAWN_WIDTH, 1.25);
  const scrolled = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(e => { scrolled.set(e.contentOffset.y); });
  const topShade = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, scrolled.get() / 60)) }));

  const [from, mid, end] = art.fade.map(f => `${f * 100}%`);
  const buttonsEnd = insets.top + 52;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <Animated.ScrollView
            onScroll={onScroll}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={{ flex: 1 }}
            contentContainerStyle={{
              flexGrow: 1, justifyContent: toBottom ? 'flex-end' : 'flex-start',
              paddingTop: buttonsEnd + fromTop * k, paddingHorizontal: layout.screenPad, paddingBottom: footer ? 0 : insets.bottom + 40,
            }}
          >
            <View pointerEvents="none" style={[styles.art, { height }]}>
              <BodyArt look={art.look} style={{ position: 'absolute', width: art.width * k, left: (width - art.width * k) / 2, top: art.top * k }} />
              <View
                style={[StyleSheet.absoluteFill, {
                  backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0) ${from}, rgba(0,0,0,${art.dark}) ${mid}, #000000 ${end})`,
                }]}
              />
            </View>
            {children}
          </Animated.ScrollView>
        </KeyboardAvoidingView>

        <Animated.View
          pointerEvents="none"
          style={[styles.topShade, { height: buttonsEnd + 24, backgroundImage: 'linear-gradient(180deg, #000000 55%, rgba(0,0,0,0) 100%)' }, topShade]}
        />
        <View pointerEvents="box-none" style={[styles.buttons, { top: insets.top + 4 }]}>
          <IconButton icon="close" label={closeLabel} onPress={onClose} />
          <View style={styles.actions}>{actions}</View>
        </View>

        {footer
          ? <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}>{footer}</View>
          : (
            <View
              pointerEvents="none"
              style={[styles.bottomShade, { height: insets.bottom + 46, backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, #000000 72%)' }]}
            />
          )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  art: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0 },
  bottomShade: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  buttons: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', gap: 8 },
  footer: { paddingTop: 10, paddingHorizontal: layout.dockPad },
});
