/**
 * About a lift: the muscles it works, your best with it and how to do it. "Add to
 * workout" starts one when none is running, then offers to open it.
 */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';

import { Button, IconButton, Txt } from '@/components/ui';
import { ArtPage, type PageArt } from '@/components/ui/ArtPage';
import { Big, BigName, ColourKey, Three } from '@/components/ui/figures';
import { EmptyState, Screen, ScreenHeader } from '@/components/ui/Screen';
import { nameSize } from '@/components/WorkoutCard';
import { EXERCISES } from '@/constants/exercises';
import { pastOf, setsLikeLastTime, useLiftHistory } from '@/lib/liftHistory';
import { gradedLook } from '@/lib/muscles';
import { useWorkout } from '@/lib/workoutContext';
import { haptic, layout, makeStyles, useTheme } from '@/theme';

const TIPS: Record<string, string[]> = {
  Chest:     ['Keep your shoulder blades pulled back throughout the movement.', 'Control the lowering: take 2 to 3 seconds on the way down.', 'Drive through your chest, not your shoulders.'],
  Back:      ['Start the pull by setting your shoulder blades down and back.', 'Think about pulling your elbows to your hips.', 'Avoid using momentum. Full range of motion matters.'],
  Shoulders: ['Keep your core tight so your lower back doesn\'t take over.', 'Lead with your elbows on lateral movements.', 'Don\'t let the traps take over. Focus on the delts.'],
  Arms:      ['Turn your palm up at the top of curls for a full biceps squeeze.', 'Keep your elbows still and avoid swinging.', 'For triceps, lock out fully at the top.'],
  Legs:      ['Brace your core before every rep.', 'Keep your knees tracking over your toes.', 'Drive through the whole foot and keep your heels down.'],
  Core:      ['Breathe out as you work.', 'Don\'t pull on your neck. Keep the tension in your abs.', 'Quality over quantity: slow, controlled reps.'],
};

const FADE: PageArt['fade'] = [[0, 0.5], [0.12, 0], [0.36, 0], [0.47, 0.85], [0.52, 1]];
/** Legs show their front and their back next to each other: half of what works is on the other side. */
const TWO: Omit<PageArt, 'look'> = { width: 419, top: 22, fade: FADE, softTop: true };
const ONE: Omit<PageArt, 'look'> = { width: 450, top: 6, fade: FADE, softTop: true };

const goBack = () => (router.canGoBack() ? router.back() : router.navigate('/train'));

/** "Dec 17", with the year when it was another one. */
function shortDate(iso: string): string {
  const d = new Date(iso);
  const otherYear = d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(otherYear ? { year: '2-digit' } : {}) });
}

export default function ExerciseDetailScreen() {
  const { c } = useTheme();
  const s = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isActive, exercises, startWorkout, addExercise } = useWorkout();
  const history = useLiftHistory();
  const [width, setWidth] = useState(0);

  const exercise = EXERCISES.find(e => e.id === id);

  if (!exercise) {
    return (
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        <ScreenHeader onBack={goBack} />
        <View style={s.notFound}>
          <EmptyState
            icon="search-outline"
            title="No page for this lift"
            body="Lifts you made yourself do not have a page yet."
            actionLabel="Go back"
            onAction={goBack}
          />
        </View>
      </Screen>
    );
  }

  const past = pastOf(history, exercise.name);
  const { key, ...look } = gradedLook(exercise);
  const legs = exercise.muscle === 'Legs';
  const art: PageArt = legs
    ? { ...TWO, look: { ...look, view: 'pairFront' }, beside: { ...look, view: 'pairBack' } }
    : { ...ONE, look };
  const named = key.map((k, i) => (i === 0 && !k.label.includes(',') ? { ...k, label: `${k.label}, the main muscle` } : k));
  const inWorkout = isActive && exercises.some(e => e.exId === exercise.id);

  const add = () => {
    if (!isActive) startWorkout(); // starts empty; the lift goes straight in
    addExercise({ id: exercise.id, name: exercise.name, muscle: exercise.muscle }, setsLikeLastTime(past));
    haptic('success');
    AccessibilityInfo.announceForAccessibility(`${exercise.name} added to your workout`);
  };

  return (
    <ArtPage
      art={art}
      fromTop={214}
      toBottom
      header={<View style={s.back}><IconButton icon="chevron-back" label="Go back" onPress={goBack} /></View>}
      footer={inWorkout
        // Back to the workout already in the stack, or replace this screen with it
        ? <Button label="Open workout" haptic="select" onPress={() => router.dismissTo('/workout')} />
        : <Button label="Add to workout" icon="add" haptic={null} onPress={add} />}
    >
      <View onLayout={e => setWidth(e.nativeEvent.layout.width)}>
        <BigName size={nameSize(exercise.name, 80, width || 357)}>{exercise.name}</BigName>
      </View>
      <View style={{ marginTop: 10, marginBottom: 16 }}><ColourKey items={named} /></View>
      {past ? (
        <Three
          items={[
            past.best.weight > 0
              ? { value: past.best.weight, unit: 'lb', label: 'Your best', color: c.accent }
              : { value: past.best.reps, unit: past.best.reps === 1 ? 'rep' : 'reps', label: 'Your best', color: c.accent },
            past.best.weight > 0
              ? { value: past.best.reps, label: past.best.reps === 1 ? 'Rep at that' : 'Reps at that' }
              : { value: past.times, label: past.times === 1 ? 'Workout' : 'Workouts' },
            { value: shortDate(past.lastAt), label: 'Last done' },
          ]}
        />
      ) : (
        <Txt variant="sub" tone="muted">New for you. {exercise.difficulty} level.</Txt>
      )}
      <View style={{ height: 14 }} />
      {(TIPS[exercise.muscle] ?? []).map((tip, i) => (
        <View key={tip} accessible accessibilityLabel={`Tip ${i + 1}: ${tip}`} style={s.tip}>
          <Big size={30} black color={c.violet} style={{ width: 18 }}>{i + 1}</Big>
          <Txt variant="sub" style={{ flex: 1, fontSize: 16, lineHeight: 22 }}>{tip}</Txt>
        </View>
      ))}
    </ArtPage>
  );
}

const useStyles = makeStyles(c => ({
  notFound: { flex: 1, justifyContent: 'center', paddingHorizontal: layout.screenPad },
  back: { alignItems: 'flex-start', paddingHorizontal: 14, paddingTop: 4 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingVertical: 9, borderTopWidth: 1, borderTopColor: c.line },
}));
