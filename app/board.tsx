/**
 * The weekly board: you and your friends by XP, time in the gym and Link Ups since
 * Monday. Opens from Today.
 */

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PlayerAvatar } from '@/components/PlayerAvatar';
import { rowEnter, rowLayout } from '@/components/social/shared';
import { plural } from '@/components/train/format';
import { Txt } from '@/components/ui';
import { Big, Num, Row } from '@/components/ui/figures';
import { BottomShade, EmptyState, ErrorState, LoadingState, Screen, ScreenHeader } from '@/components/ui/Screen';
import { Segmented } from '@/components/ui/Segmented';
import { LINKUP_NAME } from '@/constants/social';
import { useAuth } from '@/lib/authContext';
import { fitLine } from '@/lib/bigNumber';
import { ordinal, rankBoard, refreshCircle, useCircle, type BoardMeasure, type Placed } from '@/lib/circle';
import { levelOf } from '@/lib/social';
import { layout, useTheme } from '@/theme';

const MEASURES = ['xp', 'seconds', 'linkUps'] as const satisfies readonly BoardMeasure[];
const LABELS: Record<BoardMeasure, string> = { xp: 'XP', seconds: 'Gym time', linkUps: `${LINKUP_NAME}s` };
/** The same grey a week without workouts has on Friends. */
const QUIET = '#6A6A73';

/** 3 hours and 5 minutes of training is "3:05" h. */
function figure(by: BoardMeasure, value: number): { value: string; unit?: string } {
  if (by === 'xp') return { value: value.toLocaleString(), unit: 'XP' };
  if (by === 'linkUps') return { value: String(value) };
  const min = Math.round(value / 60);
  return min < 60 ? { value: String(min), unit: 'min' } : { value: `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`, unit: 'h' };
}

/** "Priya S." already ends the sentence. */
const stop = (sentence: string) => (sentence.endsWith('.') ? sentence : `${sentence}.`);

/** What it takes to move up one, or how far ahead you are. */
function gapLine(places: readonly Placed[], me: Placed, by: BoardMeasure): string {
  if (me.place === null) return 'Nothing yet this week. It starts again every Monday.';
  const words = (n: number) => { const f = figure(by, n); return f.unit ? `${f.value} ${f.unit}` : plural(n, LINKUP_NAME); };
  const above = places.filter(p => p.value > me.value).pop();
  if (above) return stop(`${words(above.value - me.value)} behind ${above.row.name}`);
  const next = places.find(p => p.row.id !== me.row.id)!;
  return stop(next.value === me.value ? `Level with ${next.row.name}` : `${words(me.value - next.value)} ahead of ${next.row.name}`);
}

export default function BoardScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const room = useWindowDimensions().width - layout.screenPad * 2;
  const { userId } = useAuth();
  const uid = userId ?? '';
  const { board, status } = useCircle(uid);
  const [by, setBy] = useState<BoardMeasure>('xp');
  useFocusEffect(useCallback(() => { void refreshCircle(uid); }, [uid]));

  const places = rankBoard(board, by);
  const me = places.find(p => p.row.id === uid);
  const place = me?.place ? ordinal(me.place) : 'No place';

  return (
    <Screen>
      <ScreenHeader title="This week" />
      {!uid || (status === 'ready' && (board.length <= 1 || !me)) ? (
        <EmptyState
          icon="people-outline"
          title="A board needs two"
          body="Add a friend and see who trains the most each week."
          actionLabel="Add friends"
          onAction={() => router.replace('/friends')}
        />
      ) : !me ? (
        status === 'error'
          ? <ErrorState title="Couldn’t load the board" onRetry={() => { void refreshCircle(uid); }} />
          : <LoadingState label="Loading the board" />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: layout.screenPad, paddingBottom: insets.bottom + 60 }}>
          <Segmented options={MEASURES} labels={LABELS} value={by} onChange={setBy} label="What the board counts" />
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel={`${place} of ${places.length}. ${gapLine(places, me, by)}`}
            style={{ marginTop: 26, marginBottom: 14 }}
          >
            <Big
              size={fitLine(place, room, 150)} black line={0.84} numberOfLines={1} maxFontSizeMultiplier={1}
              color={me.place === 1 ? c.accent : me.place ? undefined : c.textMuted}
              style={{ marginLeft: -4 }}
            >
              {place}
            </Big>
            <Txt tone="soft" style={{ lineHeight: 23, marginTop: 12 }}>{gapLine(places, me, by)}</Txt>
          </View>
          {places.map((p, i) => <Entry key={p.row.id} entry={p} by={by} me={p.row.id === uid} first={i === 0} />)}
        </ScrollView>
      )}
      <BottomShade />
    </Screen>
  );
}

function Entry({ entry: { row, value, place }, by, me, first }: { entry: Placed; by: BoardMeasure; me: boolean; first: boolean }) {
  const { c } = useTheme();
  const f = figure(by, value);
  const sub = `Level ${levelOf(row.totalXP)}, ${plural(row.workouts, 'workout')}`;
  return (
    <Animated.View
      entering={rowEnter}
      layout={rowLayout}
      accessible
      accessibilityLabel={`${place ? ordinal(place) : 'No place yet'}, ${me ? 'you' : row.name}, ${f.value} ${f.unit ?? LABELS[by]}. ${sub}`}
    >
      <Row
        first={first}
        minHeight={68}
        lead={(
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Big size={26} color={place ? undefined : QUIET} maxFontSizeMultiplier={1} style={{ width: 26 }}>{place ?? '–'}</Big>
            <PlayerAvatar id={row.id} name={row.name} me={me} />
          </View>
        )}
        title={me ? 'You' : row.name}
        sub={sub}
        right={<Num value={f.value} unit={f.unit} color={!value ? QUIET : me ? c.accent : undefined} />}
      />
    </Animated.View>
  );
}
