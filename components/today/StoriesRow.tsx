/** Under the day on Today: your story, your friends' stories, and your place on the weekly board. */

import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { firstName } from '@/components/social/shared';
import { EmptyRing, STORY_RING, StoryRing } from '@/components/story/StoryRing';
import { Button, PressableScale, Txt } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { Sheet } from '@/components/ui/Sheet';
import { requireAccount } from '@/lib/accountGate';
import { ordinal, putOnStory, rankBoard, STORY_HOURS, useCircle } from '@/lib/circle';
import type { WorkoutLog } from '@/lib/database';
import { haptic, makeStyles, space, useTheme } from '@/theme';

const openStory = (who: string) => router.push({ pathname: '/story', params: { who } });

function Tile({ label, onPress, accessibilityLabel, children }: { label: string; onPress: () => void; accessibilityLabel: string; children: ReactNode }) {
  const s = useStyles();
  return (
    <PressableScale onPress={onPress} haptic="light" accessibilityLabel={accessibilityLabel} style={s.tile}>
      {children}
      <Txt variant="caption" tone="soft" numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.label}>{label}</Txt>
    </PressableScale>
  );
}

/** What your own ring opens while nothing is on it. */
function EmptyStorySheet({ uid, workout, visible, onClose }: { uid: string; workout: WorkoutLog | null; visible: boolean; onClose: () => void }) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const put = async (log: WorkoutLog) => {
    setSaving(true);
    setFailed(false);
    try {
      await putOnStory(uid, log);
      haptic('success');
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Your story"
      footer={workout?.id
        ? <Button label="Put it on my story" loading={saving} onPress={() => { void put(workout); }} />
        : <Button label="Pick a workout" onPress={() => { onClose(); router.navigate('/train'); }} />}
    >
      <Txt tone="soft" style={{ lineHeight: 24 }}>
        {workout
          ? `You finished ${workout.workout_name}. Put it up and your friends see it for ${STORY_HOURS} hours: its lifts, sets, time and records.`
          : `Finish a workout, then put it on your story. Your friends see it for ${STORY_HOURS} hours.`}
      </Txt>
      {failed && <Txt variant="sub" tone="danger" accessibilityLiveRegion="polite" style={{ marginTop: space.sm }}>That didn’t work. Check your connection, then try again.</Txt>}
    </Sheet>
  );
}

export function StoriesRow({ uid, name, workouts }: { uid: string; name: string; workouts: readonly WorkoutLog[] }) {
  const { c } = useTheme();
  const s = useStyles();
  const { mine, friends, board, status } = useCircle(uid);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [recent, setRecent] = useState<WorkoutLog | null>(null);

  const place = rankBoard(board, 'xp').find(p => p.row.id === uid)?.place ?? null;
  const alone = board.length <= 1;
  const note = !alone || (uid && status !== 'ready') ? null
    : mine ? 'Add a friend and they will see your story.'
    : 'Finish a workout and it becomes your first story.';

  const openMine = () => {
    if (!requireAccount(uid, 'social')) return;
    if (mine) { openStory(uid); return; }
    // Whatever you finished in the last day can still go up
    const from = Date.now() - STORY_HOURS * 3_600_000;
    setRecent(workouts.reduce<WorkoutLog | null>((a, w) => {
      const at = Date.parse(w.logged_at ?? '');
      return at > from && (!a || at > Date.parse(a.logged_at ?? '')) ? w : a;
    }, null));
    setSheetOpen(true);
  };

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.scroller} contentContainerStyle={s.row}>
        <Tile label="You" onPress={openMine} accessibilityLabel={mine ? 'Your story' : 'Your story, nothing on it yet'}>
          {mine ? <StoryRing id={uid} name={name} me /> : <EmptyRing name={name} />}
        </Tile>
        {friends.map(f => (
          <Tile key={f.id} label={firstName(f.name) ?? f.name} onPress={() => openStory(f.id)} accessibilityLabel={`${f.name}’s story${f.seen ? ', seen' : ''}`}>
            <StoryRing id={f.id} name={f.name} seen={f.seen} />
          </Tile>
        ))}
        {!alone && (
          <Tile label="Board" onPress={() => router.push('/board')} accessibilityLabel={`Weekly board. ${place ? `You are ${ordinal(place)}` : 'You have no XP yet this week'}`}>
            <View style={s.board}>
              <Big size={26} black color={place ? undefined : c.textMuted} maxFontSizeMultiplier={1} style={{ marginTop: -2 }}>{place ? ordinal(place) : '–'}</Big>
            </View>
          </Tile>
        )}
        {!!note && <Txt variant="sub" tone="muted" maxFontSizeMultiplier={1.3} style={s.note}>{note}</Txt>}
      </ScrollView>
      <EmptyStorySheet uid={uid} workout={recent} visible={sheetOpen} onClose={() => setSheetOpen(false)} />
    </>
  );
}

const useStyles = makeStyles(c => ({
  scroller: { flexGrow: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingHorizontal: space.lg, paddingTop: 2, paddingBottom: 12 },
  tile: { width: STORY_RING, alignItems: 'center', gap: 5 },
  label: { lineHeight: 15, textAlign: 'center', marginHorizontal: -5 },
  board: {
    minWidth: STORY_RING, height: STORY_RING, paddingHorizontal: 4, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.field, borderWidth: 1, borderColor: c.panelHiBorder,
  },
  note: { width: 190, lineHeight: 20, marginTop: 21 },
}));
