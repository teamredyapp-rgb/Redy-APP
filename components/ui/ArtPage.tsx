/**
 * A full screen with the body as its background. The picture belongs to the
 * page, so it scrolls away under the words; what is in `header` stays where it is.
 */

import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BodyArt } from '@/components/BodyArt';
import type { BodyLook } from '@/lib/muscles';
import { layout, useTheme } from '@/theme';

/** The pictures were drawn on a screen this wide. */
const DRAWN_WIDTH = 393;
/** How much bigger the pictures are on this phone. */
export const artScale = (width: number) => Math.min(width / DRAWN_WIDTH, 1.25);
/** Where two bodies stand side by side, as shares of the width. */
const SIDE_BY_SIDE = [0.27, 0.74] as const;

export interface PageArt {
  look: BodyLook;
  /** The other side of the body, next to the first. */
  beside?: BodyLook;
  /** Width and top edge of the picture on the drawn screen. */
  width: number;
  top: number;
  /** How far to the right of the middle a body on its own stands. */
  shift?: number;
  /** How dark the picture is on the way down: [share of the screen's height, darkness from 0 to 1]. */
  fade: readonly (readonly [number, number])[];
  /** The picture comes out of the dark at its top edge. For a body that is cut off there. */
  softTop?: boolean;
}

const shade = (fade: PageArt['fade']) =>
  `linear-gradient(180deg, ${fade.map(([at, dark]) => `rgba(0,0,0,${dark}) ${at * 100}%`).join(', ')})`;

/** The body behind a page, as tall as the screen. It scrolls with whatever it is put in. `top` is where the screen starts. */
export function ArtLayer({ art, top = 0 }: { art: PageArt; top?: number }) {
  const { width, height } = useWindowDimensions();
  const k = artScale(width);
  const size = art.width * k;
  const bodies = art.beside ? [art.look, art.beside] : [art.look];
  return (
    <View pointerEvents="none" style={[styles.art, { top, height }]}>
      {bodies.map((look, i) => (
        <View
          key={i}
          style={{ position: 'absolute', width: size, left: (bodies.length > 1 ? width * SIDE_BY_SIDE[i] : width / 2 + (art.shift ?? 0) * k) - size / 2, top: art.top * k }}
        >
          <BodyArt look={look} />
          {art.softTop && <View style={[styles.softTop, { height: size * 0.26 }]} />}
        </View>
      ))}
      <View style={[StyleSheet.absoluteFill, { backgroundImage: shade(art.fade) }]} />
    </View>
  );
}

export function ArtPage({ art, header, children, footer, fromTop, toBottom }: {
  art: PageArt;
  header?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Space between the header and the words, on the drawn screen. */
  fromTop: number;
  /** A short page sits against the footer instead of under the header. */
  toBottom?: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const k = artScale(useWindowDimensions().width);
  const scrolled = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(e => { scrolled.set(e.contentOffset.y); });
  const topShade = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, scrolled.get() / 60)) }));

  const headerEnd = insets.top + 52;

  return (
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
            paddingTop: headerEnd + fromTop * k, paddingHorizontal: layout.screenPad, paddingBottom: footer ? 0 : insets.bottom + 40,
          }}
        >
          <ArtLayer art={art} />
          {children}
        </Animated.ScrollView>
      </KeyboardAvoidingView>

      <Animated.View pointerEvents="none" style={[styles.topShade, { height: headerEnd + 24 }, topShade]} />
      <View pointerEvents="box-none" style={[styles.header, { top: insets.top }]}>{header}</View>

      {footer
        ? <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}>{footer}</View>
        : <View pointerEvents="none" style={[styles.bottomShade, { height: insets.bottom + 46 }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  art: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  softTop: { position: 'absolute', top: 0, left: 0, right: 0, backgroundImage: 'linear-gradient(180deg, #000000 0%, rgba(0,0,0,0) 100%)' },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0, backgroundImage: 'linear-gradient(180deg, #000000 55%, rgba(0,0,0,0) 100%)' },
  bottomShade: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, #000000 72%)' },
  header: { position: 'absolute', left: 0, right: 0 },
  footer: { paddingTop: 10, paddingHorizontal: layout.dockPad },
});
