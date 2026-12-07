/**
 * Pieces shared by Friends, the Link Up lobby and the Link Up summary:
 * list motion, a person row, and a short failure notice for background
 * actions that can no longer show their error in place.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { PlayerAvatar } from '@/components/PlayerAvatar';
import { SaveToast, type ToastStatus } from '@/components/SaveToast';
import { PressableScale, Txt } from '@/components/ui';
import { makeStyles, space, spring } from '@/theme';

// ─── List motion: rows fade in and out, neighbours slide into place ────────────

export const rowEnter = FadeIn.springify().duration(spring.smooth.duration).dampingRatio(1);
export const rowExit = FadeOut.springify().duration(spring.snappy.duration).dampingRatio(1);
export const rowLayout = LinearTransition.springify().duration(spring.smooth.duration).dampingRatio(1);

// ─── Person row ────────────────────────────────────────────────────────────────

/** Avatar, name, one line of detail and an optional trailing control. Divided by hairlines. */
export function PersonRow({
  id, name, title, sub, trailing, onPress, accessibilityLabel, accessibilityHint, ring, badge, divider = true,
}: {
  id: string;
  /** Used for the avatar initial. */
  name: string;
  title: string;
  sub?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  ring?: string;
  badge?: 'pr' | 'done' | 'host';
  divider?: boolean;
}) {
  const s = useStyles();
  const body = (
    <>
      <PlayerAvatar id={id} name={name} size={40} ring={ring} badge={badge} />
      <View style={s.text}>
        <Txt variant="bodyStrong" numberOfLines={1}>{title}</Txt>
        {!!sub && <Txt variant="sub" tone="muted" numberOfLines={1}>{sub}</Txt>}
      </View>
      {trailing}
    </>
  );
  const style = [s.row, divider && s.divider];
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      style={style}
    >
      {body}
    </PressableScale>
  );
}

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
  const s = useStyles();
  return (
    <View style={s.dock} pointerEvents="none">
      <View style={s.dockInner}>
        <SaveToast key={flash.id} status={flash.status} message={flash.message} />
      </View>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(c => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.md },
  divider: { borderBottomWidth: 1, borderBottomColor: c.line },
  text: { flex: 1, gap: 2 },
  dock: { height: 0, zIndex: 10 },
  dockInner: { position: 'absolute', top: space.xs, left: 0, right: 0, alignItems: 'center', paddingHorizontal: space.lg },
}));
