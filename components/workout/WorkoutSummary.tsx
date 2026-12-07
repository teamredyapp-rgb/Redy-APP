/**
 * After a workout is saved: the totals, a fun comparison, average rest, every
 * exercise's sets with PRs marked, "Save as my workout" and Done.
 */

import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Panel, SectionLabel, Txt, type IconName } from '@/components/ui';
import { TextField } from '@/components/ui/forms';
import { Screen } from '@/components/ui/Screen';
import { Sheet } from '@/components/ui/Sheet';
import { VoltOrb } from '@/components/VoltOrb';
import { useAuth } from '@/lib/authContext';
import { saveWorkoutTemplate } from '@/lib/database';
import { formatSet } from '@/lib/sets';
import type { WorkSet, WorkoutExercise } from '@/lib/workoutContext';
import { haptic, layout, makeStyles, space, useTheme } from '@/theme';
import {
  avgRestSec, countDone, fmtDuration, fmtRestWords, fmtVolume, funComparison, motivationalText, setTop,
} from './format';
import { listEnter } from './layout';

export interface SummaryData {
  exercises: WorkoutExercise[];
  seconds: number;
  workoutName: string;
  totalVolume: number;
}

const isPR = (ex: WorkoutExercise, s: WorkSet) => {
  const prev = parseFloat(ex.prevWeight) || 0;
  return prev > 0 && s.done && setTop(ex, s) > prev;
};

function InfoLine({ icon, text }: { icon: IconName; text: string }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.infoLine}>
      <Ionicons name={icon} size={22} color={c.accentFg} />
      <Txt variant="sub" style={{ flex: 1 }}>{text}</Txt>
    </View>
  );
}

function SaveTemplateSheet({
  visible, onClose, initialName, exercises, onSaved,
}: { visible: boolean; onClose: () => void; initialName: string; exercises: WorkoutExercise[]; onSaved: () => void }) {
  const { userId } = useAuth();
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) { setError('Give your workout a name.'); return; }
    setError('');
    setSaving(true);
    try {
      const payload = exercises.map((ex, i) => {
        const best = ex.sets.filter(st => st.done)
          .reduce<WorkSet | null>((b, st) => (!b || setTop(ex, st) >= setTop(ex, b) ? st : b), null);
        return {
          exerciseId: ex.exId,
          name: ex.name,
          muscle: ex.muscle,
          prevWeight: best ? setTop(ex, best) : 0,
          prevReps: parseInt(best?.reps ?? '', 10) || 0,
          sortOrder: i,
          unilateral: !!ex.unilateral,
        };
      });
      await saveWorkoutTemplate(userId ?? '', trimmed, payload);
      haptic('success');
      onSaved();
    } catch {
      setError("Couldn't save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Save as my workout"
      footer={<Button label="Save" icon="bookmark-outline" onPress={() => { void save(); }} loading={saving} />}
    >
      <TextField
        label="Workout name"
        value={name}
        onChangeText={t => { setName(t); if (error) setError(''); }}
        placeholder="Push day A"
        autoCapitalize="words"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => { void save(); }}
        error={error || undefined}
      />
      <Txt variant="sub" tone="muted" style={{ marginTop: space.md }}>
        Saves these exercises and today&apos;s best sets as hints for next time.
      </Txt>
    </Sheet>
  );
}

export function WorkoutSummary({ data, onDone }: { data: SummaryData; onDone: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetKey, setSheetKey] = useState(0);
  const [saved, setSaved] = useState(false);
  const { exercises, seconds, workoutName, totalVolume } = data;

  // Android back finishes, like Done: the workout is already saved
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onDone(); return true; });
    return () => sub.remove();
  }, [onDone]);

  const prCount = exercises.filter(ex => ex.sets.some(st => isPR(ex, st))).length;
  const setsDone = countDone(exercises);
  const avgRest = avgRestSec(exercises);

  const stats = [
    { label: 'Duration', value: fmtDuration(seconds) },
    { label: 'Volume', value: fmtVolume(totalVolume) },
    { label: 'Sets', value: String(setsDone) },
    { label: exercises.length === 1 ? 'Exercise' : 'Exercises', value: String(exercises.length) },
  ];

  return (
    <Screen>
      <Animated.View entering={listEnter} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
          <View style={s.hero}>
            <VoltOrb size={112} progress={1} accessibilityLabel="Workout complete" />
            <Txt variant="label" tone="accent" style={s.heroLabel}>Workout complete</Txt>
            <Txt variant="title" style={s.center} accessibilityRole="header">{workoutName}</Txt>
            <Txt variant="body" tone="muted" style={s.center}>{motivationalText(exercises, prCount)}</Txt>
            {prCount > 0 && (
              <View style={s.prLine}>
                <Ionicons name="trophy-outline" size={20} color={c.accentFg} />
                <Txt variant="subStrong" tone="accent">
                  {prCount} personal record{prCount === 1 ? '' : 's'}
                </Txt>
              </View>
            )}
          </View>

          <Panel style={s.statsPanel}>
            {[0, 2].map(row => (
              <View key={row} style={[s.statRow, row > 0 && s.statRowDivider]}>
                {stats.slice(row, row + 2).map((st, i) => (
                  <View key={st.label} style={[s.stat, i > 0 && s.statDivider]} accessible accessibilityLabel={`${st.label}: ${st.value}`}>
                    <Txt variant="numLg" numberOfLines={1} adjustsFontSizeToFit>{st.value}</Txt>
                    <Txt variant="caption" tone="muted">{st.label}</Txt>
                  </View>
                ))}
              </View>
            ))}
          </Panel>

          {(totalVolume > 0 || avgRest !== null) && (
            <View style={s.infoBlock}>
              {totalVolume > 0 && <InfoLine icon="barbell-outline" text={`That's ${funComparison(totalVolume)} lifted today.`} />}
              {avgRest !== null && <InfoLine icon="timer-outline" text={`Average rest between sets: ${fmtRestWords(avgRest)}`} />}
            </View>
          )}

          <SectionLabel style={s.sectionLabel}>Exercises</SectionLabel>
          <Panel style={s.exPanel}>
            {exercises.map((ex, i) => {
              const done = ex.sets.filter(st => st.done);
              return (
                <View key={ex.uid} style={[s.ex, i > 0 && s.exDivider]}>
                  <View style={s.exHead}>
                    <Txt variant="bodyStrong" style={{ flex: 1 }}>{ex.name}</Txt>
                    <Txt variant="caption" tone="muted">{ex.muscle}</Txt>
                  </View>
                  {done.length === 0 ? (
                    <Txt variant="sub" tone="muted">No sets done</Txt>
                  ) : done.map((st, n) => {
                    const pr = isPR(ex, st);
                    return (
                      <View key={st.id} style={s.setLine} accessible accessibilityLabel={`Set ${n + 1}: ${formatSet(st.weight, st.reps, ex.unilateral ? st.rWeight || st.weight : undefined, ex.unilateral ? st.rReps || st.reps : undefined)}${pr ? ', personal record' : ''}`}>
                        <Txt variant="numSm" tone="muted" style={s.setNum}>{n + 1}</Txt>
                        <Txt variant="numSm" style={{ flex: 1 }}>
                          {ex.unilateral
                            ? formatSet(st.weight, st.reps, st.rWeight || st.weight, st.rReps || st.reps)
                            : formatSet(st.weight, st.reps)}
                        </Txt>
                        {pr && (
                          <View style={s.prTag}>
                            <Ionicons name="trophy-outline" size={14} color={c.accentFg} />
                            <Txt variant="caption" tone="accent">PR</Txt>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </Panel>
        </ScrollView>

        <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, space.sm) + space.sm }]}>
          {saved ? (
            <View style={s.saved} accessibilityLiveRegion="polite">
              <Ionicons name="checkmark-circle" size={22} color={c.accentFg} />
              <Txt variant="subStrong">Saved to your workouts</Txt>
            </View>
          ) : (
            <Button
              label="Save as my workout"
              icon="bookmark-outline"
              variant="secondary"
              haptic="select"
              onPress={() => { setSheetKey(k => k + 1); setSheetOpen(true); }}
            />
          )}
          <Button label="Done" onPress={onDone} />
        </View>
      </Animated.View>

      <SaveTemplateSheet
        key={sheetKey}
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        initialName={workoutName}
        exercises={exercises}
        onSaved={() => { setSheetOpen(false); setSaved(true); }}
      />
    </Screen>
  );
}

const useStyles = makeStyles(c => ({
  content: { paddingHorizontal: layout.screenPad, paddingBottom: space.xxl },
  hero: { alignItems: 'center', gap: space.xs, paddingTop: space.lg, paddingBottom: space.xl },
  heroLabel: { marginTop: space.md },
  center: { textAlign: 'center' },
  prLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.sm },

  statsPanel: { padding: 0 },
  statRow: { flexDirection: 'row' },
  statRowDivider: { borderTopWidth: 1, borderTopColor: c.line },
  stat: { flex: 1, padding: space.lg, gap: 2 },
  statDivider: { borderLeftWidth: 1, borderLeftColor: c.line },

  infoBlock: { gap: space.md, marginTop: space.lg },
  infoLine: { flexDirection: 'row', alignItems: 'center', gap: space.md },

  sectionLabel: { marginTop: space.xxl, marginBottom: space.md },
  exPanel: { paddingVertical: 0 },
  ex: { paddingVertical: space.md, gap: space.xs },
  exDivider: { borderTopWidth: 1, borderTopColor: c.line },
  exHead: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginBottom: space.xs },
  setLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 28 },
  setNum: { width: 20 },
  prTag: { flexDirection: 'row', alignItems: 'center', gap: 2 },

  bar: {
    gap: space.sm,
    paddingHorizontal: layout.screenPad, paddingTop: space.sm,
    borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.bg,
  },
  saved: { minHeight: layout.buttonMd, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs },
}));
