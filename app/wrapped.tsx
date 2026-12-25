/**
 * Redy Wrapped: the training year as a story of slides, ending in a card to
 * share. Opens full screen from Progress with a `year` param. Before the story
 * it covers the guest, loading, error and not-enough-workouts states.
 */

import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { StoryFrame } from '@/components/story/StoryFrame';
import { Button, Txt } from '@/components/ui';
import { Bar } from '@/components/ui/figures';
import { ErrorState, LoadingState } from '@/components/ui/Screen';
import { fmt, plural } from '@/components/wrapped/format';
import { Say, Sheet, Title, useStage, Words } from '@/components/wrapped/stage';
import type { Story } from '@/components/wrapped/slides';
import { WrappedPlayer } from '@/components/wrapped/WrappedPlayer';
import { YearNumber } from '@/components/wrapped/YearArt';
import { requireAccount } from '@/lib/accountGate';
import { computeBadges, EMPTY_STATS } from '@/lib/achievements';
import { useAuth } from '@/lib/authContext';
import { fitLine } from '@/lib/bigNumber';
import { fetchTotalXP } from '@/lib/database';
import { refreshProgress, useProgress } from '@/lib/progressData';
import { fetchWrapped, MIN_WORKOUTS_FOR_WRAPPED, wrappedSeason, type WrappedData } from '@/lib/wrapped';

type Loaded = { ok: true; data: WrappedData; totalXP: number } | { ok: false };

/** A page before the story: the year on top, words at the bottom. */
function Before({ year, title, end, text, children, footer }: { year: number; title: string; end: string; text: string; children?: ReactNode; footer?: boolean }) {
  const { k, room } = useStage();
  return (
    <Words art={<Sheet><YearNumber year={year} /></Sheet>} footer={footer}>
      <Title size={fitLine(title, room, 80 * k)} end={end}>{title}</Title>
      <Say style={{ marginTop: 14 * k, marginBottom: 14 * k }}>{text}</Say>
      {children}
    </Words>
  );
}

export default function WrappedScreen() {
  const { userId } = useAuth();
  const { year: yearParam } = useLocalSearchParams<{ year?: string }>();
  const year = Number(yearParam) || wrappedSeason().year;
  const label = `Redy Wrapped ${year}`;
  const { data: progress } = useProgress();

  // null while loading. `attempt` bumps on "Try again" to run the load again.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    // The badges and the profile come with the progress history; without it the story still plays.
    Promise.all([fetchWrapped(userId, year), fetchTotalXP(userId), refreshProgress(userId)])
      .then(([data, totalXP]) => { if (live) setLoaded({ ok: true, data, totalXP }); })
      .catch(() => { if (live) setLoaded({ ok: false }); });
    return () => { live = false; };
  }, [userId, year, attempt]);

  const retry = useCallback(() => { setLoaded(null); setAttempt(a => a + 1); }, []);

  // Never strand anyone here: go back if we can, otherwise to the Progress tab.
  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/progress');
  }, []);

  const story = useMemo((): Story | null => {
    if (!loaded?.ok) return null;
    const stats = progress?.stats ?? EMPTY_STATS;
    return {
      d: loaded.data,
      totalXP: loaded.totalXP,
      gender: progress?.profile?.gender,
      name: progress?.profile?.username?.trim().split(/\s+/)[0] ?? '',
      badges: computeBadges(stats, progress?.unlockDates ?? {}),
      stats,
    };
  }, [loaded, progress]);

  if (!userId) {
    return (
      <StoryFrame
        label={label}
        closeLabel="Close Wrapped"
        onClose={close}
        footer={<Button label="Create a free account" onPress={() => requireAccount(null, 'profile')} />}
      >
        <Before year={year} title="Your year" end="in lifting" text="Create a free account and your workouts turn into a Wrapped at the end of the year." footer />
      </StoryFrame>
    );
  }

  if (!story) {
    return (
      <StoryFrame label={label} closeLabel="Close Wrapped" onClose={close}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          {loaded ? <ErrorState title="Couldn’t load your year" onRetry={retry} /> : <LoadingState label={`Adding up your ${year}`} />}
        </View>
      </StoryFrame>
    );
  }

  const done = story.d.workouts;
  if (done < MIN_WORKOUTS_FOR_WRAPPED) {
    const left = MIN_WORKOUTS_FOR_WRAPPED - done;
    return (
      <StoryFrame label={label} closeLabel="Close Wrapped" onClose={close}>
        <Before year={year} title="is warming" end="up" text={`Log ${left} more ${plural(left, 'workout', 'workouts')} in ${year} and your Wrapped opens.`}>
          <Bar value={done / MIN_WORKOUTS_FOR_WRAPPED} label={`${done} of ${MIN_WORKOUTS_FOR_WRAPPED} workouts logged`} />
          <Txt variant="numSm" tone="muted" style={{ marginTop: 8 }}>{fmt(done)} of {MIN_WORKOUTS_FOR_WRAPPED} workouts</Txt>
        </Before>
      </StoryFrame>
    );
  }

  return <WrappedPlayer story={story} label={label} onClose={close} />;
}
