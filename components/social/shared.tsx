/**
 * Pieces shared by Friends, the Link Up lobby and the Link Up summary:
 * list motion, a person's row, and a short failure notice for background
 * actions that can no longer show their error in place.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { PlayerAvatar } from '@/components/PlayerAvatar';
import { SaveToast, type ToastStatus } from '@/components/SaveToast';
import { Row } from '@/components/ui/figures';
import { space, spring } from '@/theme';

// ─── List motion: rows fade in and out, neighbours slide into place ────────────

export const rowEnter = FadeIn.springify().duration(spring.smooth.duration).dampingRatio(1);
export const rowExit = FadeOut.springify().duration(spring.snappy.duration).dampingRatio(1);
export const rowLayout = LinearTransition.springify().duration(spring.smooth.duration).dampingRatio(1);

// ─── A person's row ────────────────────────────────────────────────────────────

/** Face, name, one quiet line, and whatever goes on the right. With `chevron` the whole row is one button. */
export function PersonRow({ id, name, title = name, me, ring, ...row }: {
  id: string;
  /** Whose initials are on the face. */
  name: string;
  title?: string;
  me?: boolean;
  ring?: boolean | 'seen';
  sub?: string;
  right?: ReactNode;
  chevron?: boolean;
  first?: boolean;
  minHeight?: number;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  return <Row {...row} title={title} lead={<PlayerAvatar id={id} name={name} me={me} ring={ring} />} />;
}

/** "Sophie" from "Sophie Martin". */
export const firstName = (name?: string) => name?.trim().split(/\s+/)[0];

// ─── Failure notice ────────────────────────────────────────────────────────────

interface Flash { id: number; status: ToastStatus; message?: string }

/**
 * A short notice for an action that finished in the background (an undo that
 * committed, an optimistic invite) and failed. Pair with <FlashDock />.
 */
export function useFlash(): [Flash, (message: string) => void] {
  const [flash, setFlash] = useState<Flash>({ id: 0, status: null });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((message: string) => {
    if (timer.current) clearTimeout(timer.current);
    setFlash(f => ({ id: f.id + 1, status: 'error', message }));
    timer.current = setTimeout(() => setFlash(f => ({ ...f, status: null })), 2600);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return [flash, show];
}

/** Shows the notice just under the screen header, clear of the undo toast at the bottom. */
export function FlashDock({ flash }: { flash: Flash }) {
  return (
    <View style={styles.dock} pointerEvents="none">
      <View style={styles.dockInner}>
        <SaveToast key={flash.id} status={flash.status} message={flash.message} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { height: 0, zIndex: 10 },
  dockInner: { position: 'absolute', top: space.xs, left: 0, right: 0, alignItems: 'center', paddingHorizontal: space.lg },
});
