/**
 * The workouts on a story, one after the other. `who` is the person you tapped; after
 * theirs come the friends next to them on Today. Yours plays on its own, and can be
 * taken down here.
 */

import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { firstName } from '@/components/social/shared';
import { StoryFrame } from '@/components/story/StoryFrame';
import { StoryPlayer } from '@/components/story/StoryPlayer';
import { WorkoutStoryPage } from '@/components/story/WorkoutStory';
import { Button } from '@/components/ui';
import { EmptyState, LoadingState } from '@/components/ui/Screen';
import { useAuth } from '@/lib/authContext';
import { firstUnseen, markSeen, refreshCircle, STORY_HOURS, stillUp, takeOffStory, useCircle, type Storyteller } from '@/lib/circle';

function ago(iso: string): string {
  const min = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  return min < 1 ? 'now' : min < 60 ? `${min} min ago` : `${Math.floor(min / 60)} h ago`;
}

export default function StoryScreen() {
  const { userId } = useAuth();
  const uid = userId ?? '';
  const { who = uid } = useLocalSearchParams<{ who?: string }>();
  const { status, friends, mine } = useCircle(uid);
  const waiting = !!uid && status === 'loading';
  useEffect(() => { if (waiting) void refreshCircle(uid); }, [waiting, uid]);

  // Who comes after whom stays the way it was when you opened it: seeing one moves it on Today
  const [people, setPeople] = useState<readonly Storyteller[] | null>(null);
  if (!people && !waiting) {
    const from = friends.findIndex(f => f.id === who);
    const up = stillUp(who === uid ? (mine ? [mine] : []) : from < 0 ? [] : friends.slice(from));
    setPeople(up[0]?.id === who ? up : []);
  }

  // The end can come twice while the page is leaving; going back must not
  const left = useRef(false);
  const close = useCallback(() => {
    if (left.current) return;
    left.current = true;
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }, []);

  if (!people || people.length === 0) {
    return (
      <StoryFrame label="" onClose={close}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          {people
            ? <EmptyState icon="time-outline" title="This story is over" body={`A workout stays up for ${STORY_HOURS} hours.`} />
            : <LoadingState label="Opening the story" />}
        </View>
      </StoryFrame>
    );
  }
  return <Stories uid={uid} people={people} onClose={close} />;
}

function Stories({ uid, people, onClose }: { uid: string; people: readonly Storyteller[]; onClose: () => void }) {
  const [start] = useState(() => firstUnseen(people[0]));
  const [pages] = useState(() => people.flatMap(p => p.stories.map((story, i) => ({ person: p, story, at: i }))));
  const [taking, setTaking] = useState(false);
  const [failed, setFailed] = useState(false);

  const own = (i: number) => pages[i].person.id === uid;
  const seen = useCallback((i: number) => { markSeen(uid, pages[i].person.id, pages[i].story); }, [uid, pages]);
  const takeDown = async (id: string) => {
    setTaking(true);
    setFailed(false);
    try {
      await takeOffStory(uid, id);
      onClose();
    } catch {
      setFailed(true);
      setTaking(false);
    }
  };

  return (
    <StoryPlayer
      count={pages.length}
      start={start}
      part={i => ({ from: i - pages[i].at, count: pages[i].person.stories.length })}
      label={i => (own(i) ? 'Your story' : pages[i].person.name)}
      note={i => ago(pages[i].story.postedAt)}
      footer={i => own(i) && (
        <Button
          label={failed ? 'Couldn’t take it down. Try again' : 'Take it down'}
          variant="secondary"
          loading={taking}
          onPress={() => { void takeDown(pages[i].story.id); }}
        />
      )}
      onShow={seen}
      onEnd={onClose}
      onClose={onClose}
    >
      {i => <WorkoutStoryPage story={pages[i].story} who={own(i) ? undefined : firstName(pages[i].person.name)} footer={own(i)} />}
    </StoryPlayer>
  );
}
