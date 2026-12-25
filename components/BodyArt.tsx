/**
 * The body, with the trained muscles in colour: a grey picture and, on top of it,
 * one picture per lit muscle (made by scripts/body-pictures/render.mjs).
 */

import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { BODY_VIEWS, type BodyColour, type BodyPart, type BodyView } from '@/constants/bodyPictures';
import type { BodyLook } from '@/lib/muscles';

type Parts = Partial<Record<BodyPart, { box: readonly number[] } & Partial<Record<BodyColour, number>>>>;

const share = (n: number): DimensionValue => `${n * 100}%`;

/** Fills the width it is given and keeps the picture's shape: square, or taller for a whole body. */
export const BodyArt = memo(function BodyArt({ look, style }: { look: BodyLook; style?: StyleProp<ViewStyle> }) {
  const { base, aspect, parts } = BODY_VIEWS[look.view] as { base: number; aspect: number; parts: Parts };
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width: '100%', aspectRatio: aspect }, style]}
    >
      <Image source={base} style={StyleSheet.absoluteFill} contentFit="fill" />
      {(Object.entries(look.colours) as [BodyPart, BodyColour][]).map(([part, colour]) => {
        const layer = parts[part];
        const source = layer?.[colour];
        if (!layer || !source) return null; // this muscle can't be seen from here
        const [left, top, width, height] = layer.box;
        return (
          <Image
            key={part}
            source={source}
            contentFit="fill"
            style={{ position: 'absolute', left: share(left), top: share(top), width: share(width), height: share(height) }}
          />
        );
      })}
    </View>
  );
});

/** How a small picture zooms in on its muscle: size as a share of the tile, then which part shows (0 left or top, 1 right or bottom). */
const ZOOM: Record<BodyView, readonly [number, number, number]> = {
  front: [1.5, 0.5, 0.42], chest: [1.5, 0.46, 0.42], back: [1.28, 0.5, 0.6], backBiceps: [1.28, 0.5, 0.6],
  legs: [1.65, 0.44, 0.22], legsBack: [1.3, 0.5, 0.62], upper: [1.28, 0.55, 0.55], shoulder: [1.4, 0.14, 0.4],
  press: [1.4, 0.1, 0.45], lateral: [1.35, 0.1, 0.45], triceps: [1.5, 0.72, 0.55], biceps: [1.5, 0.78, 0.62],
  squat: [1.35, 0.5, 0.4], core: [1.3, 0.5, 0.5], calves: [1.3, 0.5, 0.35],
  pairFront: [1.3, 0.5, 0.3], pairBack: [1.3, 0.5, 0.3], whole: [1, 0.5, 0], manFront: [1, 0.5, 0], manBack: [1, 0.5, 0],
};

/** The small body picture at the start of a workout's or a lift's row. */
export const BodyThumb = memo(function BodyThumb({ look, size = 52 }: { look: BodyLook; size?: number }) {
  const [zoom, x, y] = ZOOM[look.view];
  const spare = size - size * zoom;
  return (
    <View style={[styles.thumb, { width: size, height: size }]}>
      <BodyArt look={look} style={{ position: 'absolute', width: size * zoom, left: spare * x, top: spare * y }} />
      <View style={[StyleSheet.absoluteFill, styles.thumbEdge]} />
    </View>
  );
});

const styles = StyleSheet.create({
  thumb: { borderRadius: 15, overflow: 'hidden', backgroundColor: '#0B0B0D' },
  thumbEdge: { borderRadius: 15, boxShadow: 'inset 0px 0px 0px 1px rgba(255,255,255,0.10)' },
});
