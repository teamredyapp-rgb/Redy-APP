/**
 * uiEvents.ts — tiny app-wide signals between screens that don't share state,
 * e.g. the tab bar's + button asking the Food screen to focus its search.
 */

export type UIEvent = 'food:search';

const subs = new Map<UIEvent, Set<() => void>>();

export function onUIEvent(name: UIEvent, fn: () => void): () => void {
  const set = subs.get(name) ?? new Set();
  set.add(fn);
  subs.set(name, set);
  return () => { set.delete(fn); };
}

export function emitUIEvent(name: UIEvent): void {
  subs.get(name)?.forEach(fn => fn());
}
