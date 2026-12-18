/**
 * Frosted glass for cards and the tab bar: a blur of whatever is behind, a tint
 * that keeps text readable, and a thin rim that is brighter along the top, as
 * if lit from above.
 */

import { BlurView } from 'expo-blur';
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

type Kind = 'card' | 'bar';

interface Look {
  /** Laid over the blur. */
  tint: string;
  /** Used instead of the blur and tint when glass is off. */
  solid: string;
  rim: string;
  rimTop: string;
  /** Blur strength, 1 to 100. */
  blur: number;
}

export const glass: Record<'dark' | 'light', Record<Kind, Look>> = {
  dark: {
    card: { tint: 'rgba(38,38,38,0.48)', solid: '#141414', rim: 'rgba(255,255,255,0.09)', rimTop: 'rgba(255,255,255,0.30)', blur: 40 },
    bar: { tint: 'rgba(18,18,18,0.80)', solid: '#0C0C0C', rim: 'rgba(255,255,255,0.12)', rimTop: 'rgba(255,255,255,0.42)', blur: 60 },
  },
  light: {
    card: { tint: 'rgba(255,255,255,0.72)', solid: '#FFFFFF', rim: 'rgba(10,10,10,0.08)', rimTop: 'rgba(255,255,255,0.95)', blur: 40 },
    bar: { tint: 'rgba(250,250,247,0.78)', solid: '#FAFAF7', rim: 'rgba(10,10,10,0.12)', rimTop: 'rgba(255,255,255,0.95)', blur: 60 },
  },
};

// ─── Is glass on? ──────────────────────────────────────────────────────────────

let reduceTransparency = false;
let watching = false;
const listeners = new Set<() => void>();

function setReduce(on: boolean) {
  if (on === reduceTransparency) return;
  reduceTransparency = on;
  listeners.forEach(fn => fn());
}

function subscribe(fn: () => void) {
  if (!watching && Platform.OS === 'ios') {
    watching = true;
    AccessibilityInfo.isReduceTransparencyEnabled().then(setReduce).catch(() => {});
    AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
  }
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/**
 * Whether to draw real glass. Android gets solid surfaces because its blur is
 * not reliable on every phone. iOS gets them when Reduce Transparency is on.
 */
export function useGlass(): boolean {
  const reduce = useSyncExternalStore(subscribe, () => reduceTransparency, () => false);
  return Platform.OS !== 'android' && !reduce;
}

// ─── The surface ───────────────────────────────────────────────────────────────

/**
 * The glass layers. Put it first inside a view that has the same `borderRadius`;
 * it fills that view and sits behind its other children.
 */
export function GlassFill({ radius, kind = 'card' }: { radius: number; kind?: Kind }) {
  const { scheme } = useTheme();
  const on = useGlass();
  const look = glass[scheme][kind];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
      {on && (
        <BlurView
          tint={scheme === 'dark' ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight'}
          intensity={look.blur}
          // Its own radius too: in a browser the parent's rounded clip does not cut the blur
          style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: on ? look.tint : look.solid }]} />
      <View
        style={[StyleSheet.absoluteFill, {
          borderRadius: radius, borderWidth: 1, borderColor: look.rim, borderTopColor: look.rimTop,
        }]}
      />
    </View>
  );
}
