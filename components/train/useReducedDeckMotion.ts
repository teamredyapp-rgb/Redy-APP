/**
 * Whether the workout deck should use its stationary fade instead of the
 * spring. In a release build this is the phone's Reduce Motion setting and
 * nothing else. In development the preview setting in lib/devShortcuts.tsx can
 * force either branch.
 *
 * The deck runs its own spring (deckMotion.ts), so Reanimated's built-in
 * "jump to the end when Reduce Motion is on" never applies to it: this hook is
 * the only thing that decides.
 */

import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

import { previewMotionMode } from '@/lib/devShortcuts';

let systemReduce = false;
let watching = false;
const listeners = new Set<() => void>();

function setSystemReduce(on: boolean) {
  if (on === systemReduce) return;
  systemReduce = on;
  listeners.forEach(fn => fn());
}

function subscribe(fn: () => void) {
  if (!watching) {
    watching = true;
    AccessibilityInfo.isReduceMotionEnabled().then(setSystemReduce).catch(() => {});
    AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduce);
  }
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function useReducedDeckMotion(): boolean {
  const system = useSyncExternalStore(subscribe, () => systemReduce, () => false);
  const mode = previewMotionMode();
  return mode === 'system' ? system : mode === 'reduce';
}
