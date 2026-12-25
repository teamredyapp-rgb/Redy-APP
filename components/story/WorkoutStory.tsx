/** One workout on a story: the page you see after a workout, without its buttons. */

import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArtLayer, type PageArt } from '@/components/ui/ArtPage';
import { bestLifts, doneArt, DoneLiftRow, DoneWords, savedLift } from '@/components/workout/DoneWords';
import type { WorkoutStory } from '@/lib/circle';
import { layout, useTheme } from '@/theme';

/** There are fewer words than after a workout, so the body stands lower, out from under the name at the top. */
const LOWER = { top: 16, softTop: true, fade: [[0.32, 0], [0.44, 0.7], [0.52, 1]] } satisfies Partial<PageArt>;
/** Shorter than this and one lift is all that fits under the numbers. */
const SHORT = 740;

export function WorkoutStoryPage({ story, who, footer }: {
  story: WorkoutStory;
  /** Whose it is, unless it is yours. */
  who?: string;
  /** Something is pinned under it. */
  footer?: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // A workout nobody named was saved as "Workout – Dec 24"
  const title = story.workout.replace(/^Workout – .*/, 'Workout') || 'Workout';
  const lifts = story.lifts.map(savedLift);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}>
      <ArtLayer art={{ ...doneArt(title, lifts), ...LOWER }} />
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: layout.screenPad, paddingBottom: footer ? 4 : insets.bottom + 20 }}>
        <DoneWords title={title} who={who} lifts={lifts} seconds={story.seconds} volume={story.volume} width={width - layout.screenPad * 2} />
        <View style={{ height: 14 }} />
        {bestLifts(lifts).slice(0, height < SHORT ? 1 : 2).map(l => <DoneLiftRow key={l.key} lift={l} />)}
      </View>
    </View>
  );
}
