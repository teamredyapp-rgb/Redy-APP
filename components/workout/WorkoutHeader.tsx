/**
 * Logger header: back, the editable workout name, the running clock and the
 * live totals. During a Link Up a thin accent rule under the header says the
 * session is live (the Link Up bar below carries the details).
 */

import { Ionicons } from '@expo/vector-icons';
import { useRef, type ComponentRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { IconButton, Txt } from '@/components/ui';
import { useWorkoutSeconds } from '@/lib/workoutContext';
import { layout, makeStyles, minHit, radius, space, type, useTheme } from '@/theme';
import { fmtDuration, fmtVolume } from './format';
import { listEnter, listExit } from './layout';

function WorkoutClock() {
  const seconds = useWorkoutSeconds();
  const m = Math.floor(seconds / 60);
  return (
    <Txt variant="numLg" accessibilityLabel={`Workout time ${m} minute${m === 1 ? '' : 's'}`}>
      {fmtDuration(seconds)}
    </Txt>
  );
}

export function WorkoutHeader({
  name, onChangeName, onBack, exercises, setsDone, volume, live,
}: {
  name: string;
  onChangeName: (name: string) => void;
  onBack: () => void;
  exercises: number;
  setsDone: number;
  volume: number;
  /** A Link Up is running. */
  live: boolean;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const stats = [
    { label: exercises === 1 ? 'Exercise' : 'Exercises', value: String(exercises) },
    { label: 'Sets done', value: String(setsDone) },
    { label: 'Volume', value: fmtVolume(volume) },
  ];

  return (
    <View>
      <View style={s.top}>
        <IconButton icon="chevron-back" label="Leave workout" onPress={onBack} filled={false} />
        <Pressable
          onPress={() => input.current?.focus()}
          style={s.nameWrap}
          accessible={false}
        >
          <TextInput
            ref={input}
            value={name}
            onChangeText={onChangeName}
            placeholder="New workout"
            placeholderTextColor={c.textMuted}
            selectionColor={c.accentFg}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            maxLength={60}
            maxFontSizeMultiplier={1.4}
            accessibilityLabel="Workout name"
            accessibilityHint="Edit to rename this workout"
            style={s.name}
          />
          <Ionicons name="create-outline" size={20} color={c.textMuted} />
        </Pressable>
        <WorkoutClock />
      </View>

      <View style={s.stats}>
        {stats.map((st, i) => (
          <View
            key={st.label}
            style={[s.stat, i > 0 && s.statDivider]}
            accessible
            accessibilityLabel={`${st.label}: ${st.value}`}
          >
            <Txt variant="num" numberOfLines={1}>{st.value}</Txt>
            <Txt variant="caption" tone="muted" numberOfLines={1}>{st.label}</Txt>
          </View>
        ))}
      </View>

      {live && (
        <Animated.View entering={listEnter} exiting={listExit} style={s.liveRule} />
      )}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  top: {
    flexDirection: 'row', alignItems: 'center', gap: space.xs,
    paddingLeft: layout.screenPad - space.md, paddingRight: layout.screenPad,
    minHeight: minHit + space.sm,
  },
  nameWrap: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs,
    minHeight: minHit, paddingRight: space.sm,
  },
  name: { ...type.heading, flex: 1, color: c.text, paddingVertical: space.sm, paddingHorizontal: 0 },
  stats: {
    flexDirection: 'row', marginHorizontal: layout.screenPad, marginTop: space.xs, marginBottom: space.md,
    backgroundColor: c.panel, borderRadius: radius.lg,
  },
  stat: { flex: 1, paddingVertical: space.md, paddingHorizontal: space.lg, gap: 2 },
  statDivider: { borderLeftWidth: 1, borderLeftColor: c.line },
  liveRule: { height: 2, backgroundColor: c.accent },
}));
