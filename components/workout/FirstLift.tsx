/**
 * An empty workout: how rested each muscle group is, filled up like a tank, and two
 * lifts for what is most rested. Tapping a group shows its lifts.
 */

import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { BodyThumb } from '@/components/BodyArt';
import { hasDetailPage } from '@/components/train/format';
import { IconButton, PressableScale, Txt } from '@/components/ui';
import { Big, BigName, Row, statusColor } from '@/components/ui/figures';
import { EXERCISES } from '@/constants/exercises';
import type { LiftHistory } from '@/lib/liftHistory';
import { GROUPS, muscleRest, restWord, type Group } from '@/lib/muscleRest';
import { liftLook } from '@/lib/muscles';
import type { WorkoutLog } from '@/lib/database';
import { font, layout, makeStyles, useTheme } from '@/theme';

const INK = '#0A0A0A';
/** The name sits across this part of a tile, so a tank fills up to under it or past it, never half way. */
const UNDER_NAME = 0.72;
const PAST_NAME = 0.92;

interface Suggestion { id: string; name: string; muscle: string; last?: string }

/** Lifts you do most for whatever is most rested, or a well-known one until you have some. */
function suggestions(rest: Record<Group, number>, history: LiftHistory): Suggestion[] {
  const share = (muscle: string) => rest[muscle as Group] ?? 0;
  const yours = [...history.values()]
    .filter(l => share(l.muscle) >= 0.6)
    .sort((a, b) => Math.round(share(b.muscle) * 4) - Math.round(share(a.muscle) * 4) || b.times - a.times)
    .map(l => ({
      id: l.exId, name: l.name, muscle: l.muscle,
      last: l.lastBest.weight > 0 ? `${l.lastBest.weight} lb × ${l.lastBest.reps}` : `${l.lastBest.reps} reps`,
    }));
  const known = ['Bench Press', 'Back Squat', 'Lat Pulldown', 'Barbell Overhead Press']
    .flatMap(name => EXERCISES.filter(e => e.name === name))
    .filter(e => !yours.some(y => y.name === e.name))
    .sort((a, b) => share(b.muscle) - share(a.muscle));
  return [...yours, ...known].slice(0, 2);
}

function Tank({ group, share, onPress }: { group: Group; share: number; onPress: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  const fill = share >= 0.8 ? Math.max(share, PAST_NAME) : Math.min(share, UNDER_NAME);
  const over = fill >= PAST_NAME;
  return (
    <PressableScale onPress={onPress} haptic="select" accessibilityLabel={`${group}, ${restWord(share).toLowerCase()}`} accessibilityHint="Shows its lifts" style={s.tank}>
      <View style={[s.fill, { height: `${fill * 100}%`, backgroundColor: statusColor(c, share) }]} />
      <Big size={group.length > 7 ? 22 : 25} black maxFontSizeMultiplier={1.1} color={over ? INK : c.text} numberOfLines={1}>{group}</Big>
      <Text maxFontSizeMultiplier={1.2} style={[s.word, { color: fill >= 0.26 ? INK : c.text }]}>{restWord(share)}</Text>
      <View style={[StyleSheet.absoluteFill, s.edge]} />
    </PressableScale>
  );
}

export function FirstLift({ workouts, history, now, onGroup, onAdd, onInfo }: {
  workouts: readonly WorkoutLog[];
  history: LiftHistory;
  /** When the workout began. */
  now: number;
  onGroup: (group: Group) => void;
  onAdd: (lift: { id: string; name: string; muscle: string }) => void;
  onInfo: (id: string) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const rest = useMemo(() => muscleRest(workouts, now), [workouts, now]);
  const lifts = useMemo(() => suggestions(rest, history), [rest, history]);
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.page}>
      <BigName size={78} line={0.84}>Pick your first lift</BigName>
      <Txt tone="soft" style={s.line}>The fuller the tile, the more rested the muscle. Tap one to see its lifts.</Txt>
      <View style={{ gap: 8, marginBottom: 16 }}>
        {[GROUPS.slice(0, 3), GROUPS.slice(3)].map(row => (
          <View key={row[0]} style={{ flexDirection: 'row', gap: 8 }}>
            {row.map(g => <Tank key={g} group={g} share={rest[g]} onPress={() => onGroup(g)} />)}
          </View>
        ))}
      </View>
      {lifts.map(lift => (
        <Row
          key={lift.name}
          big
          lead={<BodyThumb look={liftLook(lift)} />}
          title={lift.name}
          sub={(
            <Txt variant="sub" tone="muted" style={{ marginTop: 4 }}>
              {lift.last ? <>Last time <Text style={{ fontFamily: font.bold, color: c.accent }}>{lift.last}</Text></> : lift.muscle}
            </Txt>
          )}
          onPress={() => (hasDetailPage(lift.id) ? onInfo(lift.id) : onAdd(lift))}
          accessibilityLabel={`${lift.name}${lift.last ? `, last time ${lift.last}` : ''}`}
          right={<IconButton icon="add" label={`Add ${lift.name}`} haptic="light" onPress={() => onAdd(lift)} />}
        />
      ))}
    </ScrollView>
  );
}

const useStyles = makeStyles(() => ({
  page: { paddingHorizontal: layout.screenPad, paddingTop: 6, paddingBottom: 8 },
  line: { fontSize: 16, lineHeight: 22, marginTop: 12, marginBottom: 18 },
  tank: { flex: 1, height: 128, borderRadius: 20, overflow: 'hidden', backgroundColor: '#141417', padding: 12, paddingRight: 4, justifyContent: 'space-between' },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  word: { fontFamily: font.bold, fontSize: 14, lineHeight: 17 },
  edge: { borderRadius: 20, boxShadow: 'inset 0px 0px 0px 1px rgba(255,255,255,0.08)' },
}));
