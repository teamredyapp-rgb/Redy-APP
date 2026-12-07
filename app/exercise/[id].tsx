/**
 * Exercise detail: what it works, how hard it is and coaching tips, with
 * "Add to workout" pinned at the bottom. Adding starts a workout first when
 * none is running, then offers to open it.
 */

import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { MiniBody } from '@/components/MiniBody';
import { ActionButton } from '@/components/train/ActionButton';
import { Panel, SectionLabel, Txt } from '@/components/ui';
import { EmptyState, Screen, ScreenHeader } from '@/components/ui/Screen';
import { EXERCISES } from '@/constants/exercises';
import { useWorkout } from '@/lib/workoutContext';
import { haptic, layout, makeStyles, space, useTheme } from '@/theme';

const TIPS: Record<string, string[]> = {
  Chest:     ['Keep your shoulder blades pulled back throughout the movement.', 'Control the lowering: take 2 to 3 seconds on the way down.', 'Drive through your chest, not your shoulders.'],
  Back:      ['Start the pull by setting your shoulder blades down and back.', 'Think about pulling your elbows to your hips.', 'Avoid using momentum. Full range of motion matters.'],
  Shoulders: ['Keep your core tight so your lower back doesn\'t take over.', 'Lead with your elbows on lateral movements.', 'Don\'t let the traps take over. Focus on the delts.'],
  Arms:      ['Turn your palm up at the top of curls for a full biceps squeeze.', 'Keep your elbows still and avoid swinging.', 'For triceps, lock out fully at the top.'],
  Legs:      ['Brace your core before every rep.', 'Keep your knees tracking over your toes.', 'Drive through the whole foot and keep your heels down.'],
  Core:      ['Breathe out as you work.', 'Don\'t pull on your neck. Keep the tension in your abs.', 'Quality over quantity: slow, controlled reps.'],
};

const goBack = () => (router.canGoBack() ? router.back() : router.navigate('/train'));

export default function ExerciseDetailScreen() {
  const { c } = useTheme();
  const s = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isActive, exercises, startWorkout, addExercise } = useWorkout();
  const [justAdded, setJustAdded] = useState(false);

  const exercise = EXERCISES.find(e => e.id === id);

  if (!exercise) {
    return (
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        <ScreenHeader onBack={goBack} />
        <View style={s.notFound}>
          <EmptyState
            icon="search-outline"
            title="Exercise not found"
            body="This exercise isn't in the built-in library. Custom exercises don't have a detail page yet."
            actionLabel="Go back"
            actionIcon="chevron-back"
            onAction={goBack}
          />
        </View>
      </Screen>
    );
  }

  const tips = TIPS[exercise.muscle] ?? [];
  const inWorkout = isActive && exercises.some(e => e.exId === exercise.id);

  const facts = [
    { label: 'Primary muscle', value: exercise.muscle },
    ...(exercise.secondary ? [{ label: 'Also works', value: exercise.secondary }] : []),
    { label: 'Level', value: exercise.difficulty },
  ];

  const add = () => {
    if (!isActive) startWorkout(); // starts empty; the exercise goes straight in
    addExercise({ id: exercise.id, name: exercise.name, muscle: exercise.muscle });
    haptic('success');
    setJustAdded(true);
    AccessibilityInfo.announceForAccessibility(`${exercise.name} added to your workout`);
  };

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <ScreenHeader />

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.hero}>
          <MiniBody muscle={exercise.muscle} size="large" />
          <Txt variant="title" accessibilityRole="header" style={s.flex}>{exercise.name}</Txt>
        </View>

        <Panel style={s.listPanel}>
          {facts.map((f, i) => (
            <View key={f.label} style={[s.fact, i > 0 && s.divider]} accessible accessibilityLabel={`${f.label}: ${f.value}`}>
              <Txt variant="sub" tone="muted">{f.label}</Txt>
              <Txt variant="bodyStrong" style={s.factValue}>{f.value}</Txt>
            </View>
          ))}
        </Panel>

        {tips.length > 0 && (
          <View>
            <SectionLabel style={s.label}>Coaching tips</SectionLabel>
            <Panel style={s.listPanel}>
              {tips.map((tip, i) => (
                <View key={tip} style={[s.tip, i > 0 && s.divider]}>
                  <Txt variant="numSm" tone="accent" style={s.tipNum}>{i + 1}</Txt>
                  <Txt variant="body" style={s.flex}>{tip}</Txt>
                </View>
              ))}
            </Panel>
          </View>
        )}
      </ScrollView>

      <View style={s.footer}>
        {inWorkout ? (
          <Animated.View entering={FadeIn} style={s.status} accessibilityLiveRegion="polite">
            <Ionicons name="checkmark-circle-outline" size={22} color={c.accentFg} />
            <Txt variant="bodyStrong" style={s.flex}>{justAdded ? 'Added to your workout' : 'In your current workout'}</Txt>
          </Animated.View>
        ) : (
          <Txt variant="sub" tone="muted" style={s.hint}>
            {isActive ? 'Adds it to the workout in progress.' : 'Starts a new workout with this exercise.'}
          </Txt>
        )}
        {inWorkout
          ? <ActionButton
              label="Open workout"
              icon="barbell-outline"
              // Back to the workout already in the stack, or replace this screen with it
              onPress={() => router.dismissTo('/workout')}
            />
          : <ActionButton label="Add to workout" icon="add" onPress={add} />}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  notFound: { flex: 1, justifyContent: 'center', paddingHorizontal: layout.screenPad },
  content: { paddingHorizontal: layout.screenPad, paddingTop: space.sm, paddingBottom: space.xxl, gap: space.xl },
  hero: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
  listPanel: { paddingVertical: space.xs },
  label: { marginBottom: space.md },
  divider: { borderTopWidth: 1, borderTopColor: c.line },
  fact: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg, minHeight: layout.row, paddingVertical: space.sm },
  factValue: { flexShrink: 1, textAlign: 'right' },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: space.md },
  tipNum: { width: 20, paddingTop: 2 },
  footer: {
    paddingHorizontal: layout.screenPad, paddingTop: space.md, paddingBottom: space.sm, gap: space.sm,
    borderTopWidth: 1, borderTopColor: c.line,
  },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  hint: { textAlign: 'center' },
}));
