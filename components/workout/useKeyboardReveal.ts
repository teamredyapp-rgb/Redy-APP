/**
 * Keeps the set row being edited above the keyboard. The screen's
 * KeyboardAvoidingView shrinks the list; this then scrolls the focused row
 * into the space that is left (once the keyboard is up, or right away when
 * focus moves between fields while it is already up).
 */

import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import {
  Keyboard,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type View,
} from 'react-native';

import { space } from '@/theme';

/** A set row (or anything else in the list) to keep in view. */
export type RowRef = ComponentRef<typeof View>;

/** Wait for the list to finish resizing around the keyboard before measuring. */
const SETTLE_MS = 60;

export function useKeyboardReveal() {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const contentRef = useRef<RowRef>(null);
  const offset = useRef(0);
  const viewport = useRef(0);
  const pending = useRef<RowRef | null>(null);

  const scrollToRow = useCallback((row: RowRef) => {
    const content = contentRef.current;
    if (!content) return;
    row.measureLayout(content, (_x: number, y: number, _w: number, h: number) => {
      const top = offset.current;
      const bottom = top + viewport.current;
      if (y + h + space.lg > bottom) {
        scrollRef.current?.scrollTo({ y: y + h + space.lg - viewport.current, animated: true });
      } else if (y - space.lg < top) {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - space.lg), animated: true });
      }
    }, () => {});
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      const row = pending.current;
      pending.current = null;
      if (row) timer = setTimeout(() => scrollToRow(row), SETTLE_MS);
    });
    return () => { sub.remove(); clearTimeout(timer); };
  }, [scrollToRow]);

  const reveal = useCallback((row: RowRef | null) => {
    if (!row) return;
    if (Keyboard.isVisible()) scrollToRow(row);
    else pending.current = row;
  }, [scrollToRow]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  }, []);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    viewport.current = e.nativeEvent.layout.height;
  }, []);

  return { scrollRef, contentRef, reveal, onScroll, onLayout };
}
