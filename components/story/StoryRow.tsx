/** "Put it on your story", under a workout you just finished. Tapping it again takes it down. */

import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, View } from 'react-native';

import { firstName } from '@/components/social/shared';
import { Row, RowIcon } from '@/components/ui/figures';
import { useAuth } from '@/lib/authContext';
import { putOnStory, refreshCircle, STORY_HOURS, takeOffStory, useCircle, type BoardRow } from '@/lib/circle';
import type { WorkoutLog } from '@/lib/database';
import { haptic, useTheme } from '@/theme';

/** "Dani, Marcus and Priya will see it" */
function audience(friends: readonly BoardRow[]): string {
  if (friends.length === 0) return 'Add a friend and they will see it';
  const names = friends.map(f => firstName(f.name) ?? f.name).sort((a, b) => a.localeCompare(b));
  const shown = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more`] : names;
  const last = shown.pop();
  return `${shown.length > 0 ? `${shown.join(', ')} and ` : ''}${last} will see it`;
}

export function StoryRow({ workout }: { workout: WorkoutLog }) {
  const { c } = useTheme();
  const { userId } = useAuth();
  const uid = userId ?? '';
  const { mine, board, status } = useCircle(uid);
  const [busy, setBusy] = useState(false);
  /** Where it was when a tap failed. Once it has moved after all, there is nothing to say. */
  const [failed, setFailed] = useState<boolean | null>(null);
  useEffect(() => { void refreshCircle(uid); }, [uid]);

  const up = !!mine?.stories.some(s => s.id === workout.id);
  const toggle = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await (up ? takeOffStory(uid, workout.id!) : putOnStory(uid, workout));
      haptic('success');
      AccessibilityInfo.announceForAccessibility(up ? 'Taken off your story' : 'On your story');
    } catch {
      haptic('warning');
      setFailed(up);
    } finally {
      setBusy(false);
    }
  };

  const sub = failed === up ? 'That didn’t work. Check your connection, then try again.'
    : up ? `Up for ${STORY_HOURS} hours. Tap to take it down.`
    : status === 'ready' ? audience(board.filter(b => b.id !== uid))
    : 'Your friends will see it';

  return (
    <Row
      lead={<View style={{ width: 52, alignItems: 'center' }}><RowIcon name={up ? 'checkmark' : 'share-outline'} color={up ? c.violet : undefined} /></View>}
      title={up ? 'On your story' : 'Put it on your story'}
      titleColor={c.violet}
      sub={sub}
      right={busy ? <ActivityIndicator color={c.violet} /> : undefined}
      whole
      chevron={!up && !busy}
      disabled={busy}
      onPress={() => { void toggle(); }}
      accessibilityHint={sub}
    />
  );
}
