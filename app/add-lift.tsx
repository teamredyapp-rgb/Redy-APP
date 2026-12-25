/** Adding lifts to the workout in progress. `muscle` is the group to start on. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { LiftPicker, type PickedLift } from '@/components/lifts/LiftPicker';
import { pastOf, setsLikeLastTime, useLiftHistory } from '@/lib/liftHistory';
import { useWorkout } from '@/lib/workoutContext';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/workout'));

export default function AddLiftScreen() {
  const { muscle } = useLocalSearchParams<{ muscle?: string }>();
  const { isActive, exercises, startWorkout, addExercise, removeExercise } = useWorkout();
  const history = useLiftHistory();

  // What was in the workout when this opened. After a reload the workout itself comes back a moment later.
  const uids = () => new Set(exercises.map(e => e.uid));
  const [before, setBefore] = useState<ReadonlySet<string> | null>(isActive ? uids : null);
  if (before === null && isActive) setBefore(uids());
  const added = before ? exercises.filter(e => !before.has(e.uid)) : [];

  const onToggle = (lift: PickedLift) => {
    const again = added.find(e => e.exId === lift.id);
    if (again) { removeExercise(again.uid); return; }
    if (!isActive) { startWorkout(); setBefore(new Set()); }
    addExercise(lift, setsLikeLastTime(pastOf(history, lift.name)));
  };

  return (
    <LiftPicker
      muscle={muscle}
      addedIds={added.map(e => e.exId)}
      onToggle={onToggle}
      onOpen={id => router.push({ pathname: '/exercise/[id]', params: { id } })}
      onBack={goBack}
      onDone={goBack}
    />
  );
}
