/**
 * Redy Wrapped: the training year as a story of slides, ending in a card to
 * share. Opens full screen from Progress with a `year` param. Before the story
 * it covers the guest, loading, error and not-enough-workouts states.
 */

import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, Meter, Txt } from '@/components/ui';
import { ErrorState, LoadingState } from '@/components/ui/Screen';
import { VoltOrb } from '@/components/VoltOrb';
import { StoryFrame } from '@/components/wrapped/StoryFrame';
import { StoryPlayer } from '@/components/wrapped/StoryPlayer';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { fetchTotalXP } from '@/lib/database';
import { fetchWrapped, MIN_WORKOUTS_FOR_WRAPPED, wrappedSeason, type WrappedData } from '@/lib/wrapped';
import { makeStyles, space } from '@/theme';

type Loaded = { ok: true; data: WrappedData; totalXP: number } | { ok: false };

export default function WrappedScreen() {
  const s = useStyles();
  const { userId } = useAuth();
  const { year: yearParam } = useLocalSearchParams<{ year?: string }>();
  const year = Number(yearParam) || wrappedSeason().year;
  const label = `Redy Wrapped ${year}`;

  // null while loading. `attempt` bumps on "Try again" to run the load again.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    // Total XP drives the level orb's progress to the next level.
    Promise.all([fetchWrapped(userId, year), fetchTotalXP(userId)])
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

  if (!userId) {
    return (
      <StoryFrame
        label={label}
        onClose={close}
        footer={<Button label="Create a free account" onPress={() => requireAccount(null, 'profile')} style={s.footerBtn} />}
      >
        <View style={s.state}>
          <VoltOrb size={160} progress={0} accessibilityLabel="Redy" />
          <Txt variant="title" style={s.center}>Your year in lifting</Txt>
          <Txt variant="body" tone="muted" style={s.center}>
            Create a free account and your workouts turn into a Wrapped at the end of the year.
          </Txt>
        </View>
      </StoryFrame>
    );
  }

  if (loaded && !loaded.ok) {
    return (
      <StoryFrame label={label} onClose={close}>
        <View style={s.state}>
          <ErrorState title="Couldn’t load your year" onRetry={retry} />
        </View>
      </StoryFrame>
    );
  }

  if (!loaded) {
    return (
      <StoryFrame label={label} onClose={close}>
        <View style={s.state}>
          <LoadingState label={`Crunching your ${year}…`} />
        </View>
      </StoryFrame>
    );
  }

  const { data, totalXP } = loaded;
  if (data.workouts < MIN_WORKOUTS_FOR_WRAPPED) {
    const left = MIN_WORKOUTS_FOR_WRAPPED - data.workouts;
    return (
      <StoryFrame label={label} onClose={close}>
        <View style={s.state}>
          <Txt variant="title" style={s.center}>Your Wrapped is still warming up</Txt>
          <Txt variant="body" tone="muted" style={s.center}>
            Log {left} more workout{left === 1 ? '' : 's'} in {year} to unlock it.
          </Txt>
          <View style={s.meter}>
            <Meter
              value={data.workouts / MIN_WORKOUTS_FOR_WRAPPED}
              segments={MIN_WORKOUTS_FOR_WRAPPED}
              label={`${data.workouts} of ${MIN_WORKOUTS_FOR_WRAPPED} workouts logged`}
            />
            <Txt variant="numSm" tone="muted" style={s.center}>
              {data.workouts} / {MIN_WORKOUTS_FOR_WRAPPED} workouts
            </Txt>
          </View>
        </View>
      </StoryFrame>
    );
  }

  return <StoryPlayer data={data} totalXP={totalXP} label={label} onClose={close} />;
}

const useStyles = makeStyles(() => ({
  state: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: space.md, paddingBottom: space.xxxl },
  center: { textAlign: 'center' },
  footerBtn: { marginTop: space.md },
  meter: { alignSelf: 'stretch', gap: space.sm, marginTop: space.lg },
}));
