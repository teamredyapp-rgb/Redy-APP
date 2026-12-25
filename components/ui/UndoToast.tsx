/**
 * Undo instead of "Are you sure?".
 *
 *   const showUndo = useUndoToast();
 *   removeFromList(item);                       // update the screen straight away
 *   showUndo({
 *     message: 'Entry deleted',
 *     onUndo:   () => putBack(item),            // tapped Undo
 *     onCommit: () => deleteFromServer(item.id) // 5 s passed, or another toast replaced this one
 *   });
 *
 * The real delete only happens in onCommit, so Undo never needs a second request.
 * The toast lives at the root of the app: close any open sheet before showing it.
 */

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic, layout, minHit, radius, space, spring, useTheme } from '@/theme';
import { PressableScale, Txt } from './index';

const VISIBLE_MS = 5000;

export interface UndoOptions {
  message: string;
  onUndo: () => void;
  onCommit?: () => void | Promise<void>;
}

const UndoContext = createContext<(opts: UndoOptions) => void>(() => {});

export function useUndoToast(): (opts: UndoOptions) => void {
  return useContext(UndoContext);
}

export function UndoToastProvider({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState<UndoOptions | null>(null);
  const pending = useRef<UndoOptions | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = useSharedValue(0);

  const commit = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const p = pending.current;
    pending.current = null;
    if (p?.onCommit) void Promise.resolve(p.onCommit()).catch(() => {});
  }, []);

  const hide = useCallback(() => {
    shown.set(withSpring(0, spring.snappy));
    setCurrent(null);
  }, [shown]);

  const show = useCallback((opts: UndoOptions) => {
    commit(); // an earlier delete is final once a new one starts
    pending.current = opts;
    setCurrent(opts);
    shown.set(withSpring(1, spring.snappy));
    timer.current = setTimeout(() => { commit(); hide(); }, VISIBLE_MS);
  }, [commit, hide, shown]);

  const undo = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const p = pending.current;
    pending.current = null;
    haptic('light');
    p?.onUndo();
    hide();
  }, [hide]);

  // Leaving the app's root (sign-out, reload) still finishes a pending delete
  useEffect(() => commit, [commit]);

  const anim = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: (1 - shown.get()) * 16 }],
  }));

  return (
    <UndoContext.Provider value={show}>
      {children}
      {current && (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.dock, { paddingBottom: insets.bottom + layout.tabBar + space.md }]}>
          <Animated.View
            accessibilityLiveRegion="polite"
            style={[styles.toast, { backgroundColor: c.panelHi, borderColor: c.panelHiBorder }, anim]}
          >
            <Txt variant="sub" numberOfLines={2} style={{ flex: 1 }}>{current.message}</Txt>
            <PressableScale onPress={undo} accessibilityLabel="Undo" style={styles.undo}>
              <Txt variant="subStrong" tone="accent">Undo</Txt>
            </PressableScale>
          </Animated.View>
        </View>
      )}
    </UndoContext.Provider>
  );
}

const styles = StyleSheet.create({
  dock: { justifyContent: 'flex-end', paddingHorizontal: space.lg },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    minHeight: 56, paddingLeft: space.lg, paddingRight: space.sm,
    borderRadius: radius.md, borderWidth: 1.5,
  },
  undo: { minHeight: minHit, minWidth: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
});
