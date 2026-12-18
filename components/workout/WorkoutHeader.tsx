/**
 * Logger header: back, the editable workout name, the running clock and a
 * meter with one segment per set, filling as sets are logged, over the live
 * totals. During a Link Up a thin accent rule under the header says the
 * session is live (the Link Up bar below carries the details).
 */

import { Ionicons } from '@expo/vector-icons';
import { useRef, type ComponentRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { IconButton, Meter, Txt } from '@/components/ui';
import { useWorkoutSeconds } from '@/lib/workoutContext';
import { layout, makeStyles, minHit, space, type, useTheme } from '@/theme';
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
  name, onChangeName, onBack, exercises, setsDone, setsTotal, volume, live,
}: {
  name: string;
  onChangeName: (name: string) => void;
  onBack: () => void;
  exercises: number;
  setsDone: number;
  setsTotal: number;
  volume: number;
  /** A Link Up is running. */
  live: boolean;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const input = useRef<ComponentRef<typeof TextInput>>(null);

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

      <View style={s.progress}>
        <Meter value={setsTotal ? setsDone / setsTotal : 0} segments={Math.min(setsTotal || 12, 24)} height={8} label="Sets done" />
        <View style={s.totals}>
          <Txt variant="sub" tone="muted" numberOfLines={1} style={s.flex}>
            {setsTotal
              ? `${setsDone} of ${setsTotal} sets · ${exercises} ${exercises === 1 ? 'exercise' : 'exercises'}`
              : 'No sets yet'}
          </Txt>
          <Txt variant="numSm" accessibilityLabel={`Volume: ${fmtVolume(volume)}`}>{fmtVolume(volume)}</Txt>
        </View>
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
  flex: { flex: 1 },
  progress: { marginHorizontal: layout.screenPad, marginTop: space.xs, marginBottom: space.lg, gap: space.sm },
  totals: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  liveRule: { height: 2, backgroundColor: c.accent },
}));
