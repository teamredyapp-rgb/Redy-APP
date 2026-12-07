import { DONE_BAR_ID, KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Alert,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Reanimated, { ZoomIn } from 'react-native-reanimated';

import { AppBackground } from '@/components/AppBackground';
import { BackButton } from '@/components/BackButton';
import {
  DIFF_COLOR,
  EXERCISES,
  MUSCLE_COLOR,
  MUSCLE_GROUPS,
  type Exercise,
  type MuscleGroup,
} from '@/constants/exercises';
import {
  fetchCustomExercises,
  fetchWorkoutTemplateById,
  insertCustomExercise,
  insertWorkoutLog,
  saveWorkoutTemplate,
  updateTemplateProgress,
} from '@/lib/database';
import {
  type SetType,
  type WorkSet,
  type WorkoutExercise,
  useWorkout,
  useWorkoutSeconds,
} from '@/lib/workoutContext';
import { useFavorites } from '@/lib/useFavorites';
import { formatSet, setVolume, topWeight } from '@/lib/sets';
import { useAuth } from '@/lib/authContext';
import { requireAccount } from '@/lib/accountGate';
import { LinkUpBar, PartnerToast } from '@/components/LinkUpBar';
import { EdgeGlow } from '@/components/EdgeGlow';
import { groupTheme } from '@/constants/social';
import {
  bestByExercise, finishLinkUp, liveStats, postLinkUpEvent, sessionBest, setActiveLinkUp,
  updateMyStats, useActiveLinkUp, useLinkUpLive, type LinkUpEvent,
} from '@/lib/linkUp';
import { refreshProgress, useProgress } from '@/lib/progressData';

// ─── Constants ─────────────────────────────────────────────────────────────────

const SET_TYPES: Record<SetType, { label: string; color: string; desc: string }> = {
  W:  { label: 'Warmup',      color: '#ffd93d', desc: 'Light sets to prepare joints & CNS'    },
  A:  { label: 'Acclimation', color: '#4ecdc4', desc: 'Progressive loading to working weight' },
  WS: { label: 'Working Set', color: '#4a90e2', desc: 'Primary training stimulus'             },
  DS: { label: 'Drop Set',    color: '#ff6b6b', desc: 'Reduce weight after reaching failure'  },
  BO: { label: 'Back Off',    color: '#c084fc', desc: 'Submaximal sets after heavy work'      },
};

const SET_TYPE_ORDER: SetType[] = ['W', 'A', 'WS', 'DS', 'BO'];

const RIR_LABELS = ['Failure', '1 left', '2 left', '3 left', '4 left', '5+'];

// ─── Helpers ───────────────────────────────────────────────────────────────────

function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function fmtRest(ms: number) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60), r = s % 60;
  return r > 0 ? `${m}m ${r}s` : `${m}m`;
}

function fmtVolume(vol: number): string {
  if (vol >= 1000) return `${(vol / 1000).toFixed(1)}k lbs`;
  return `${Math.round(vol)} lbs`;
}

function funComparison(lbs: number): string {
  if (lbs >= 300000) return `${(lbs / 300000).toFixed(1)}× a blue whale`;
  if (lbs >= 12000)  return `${(lbs / 12000).toFixed(1)}× an elephant`;
  if (lbs >= 3000)   return `${(lbs / 3000).toFixed(1)}× a small car`;
  if (lbs >= 900)    return `${(lbs / 900).toFixed(1)}× a grand piano`;
  if (lbs >= 150)    return `${(lbs / 150).toFixed(1)}× a refrigerator`;
  return `${Math.round(lbs)} lbs — keep pushing!`;
}

function avgRestSec(exs: WorkoutExercise[]): number | null {
  const gaps: number[] = [];
  for (const ex of exs) {
    const done = ex.sets.filter(s => s.done && s.doneAt !== null);
    for (let i = 1; i < done.length; i++) {
      const gap = ((done[i].doneAt as number) - (done[i - 1].doneAt as number)) / 1000;
      if (gap > 0 && gap < 600) gaps.push(gap);
    }
  }
  if (gaps.length === 0) return null;
  return gaps.reduce((a, b) => a + b, 0) / gaps.length;
}

function motivationalText(exs: WorkoutExercise[], prCount: number): string {
  const muscles = [...new Set(exs.map(e => e.muscle))];
  const focus   = muscles.length === 1 ? muscles[0] : muscles.slice(0, 2).join(' & ');
  if (prCount > 1) return `${prCount} personal records smashed. ${focus} is getting stronger.`;
  if (prCount === 1) return `Personal record hit. That ${focus} session was the real deal.`;
  const setsDone = exs.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0);
  if (setsDone === 0) return 'Showing up is half the battle.';
  if (setsDone >= 15)  return `Beast mode. ${setsDone} sets logged — ${focus} worked hard today.`;
  return `Solid session. ${focus} training locked in.`;
}

// ─── Set Type Menu ─────────────────────────────────────────────────────────────

function SetTypeMenu({
  visible, current, onSelect, onClose,
}: {
  visible: boolean; current: SetType;
  onSelect: (t: SetType) => void; onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={stmS.backdrop} />
      </TouchableWithoutFeedback>
      <View style={stmS.sheet} pointerEvents="box-none">
        <View style={stmS.card}>
          <Text style={stmS.title}>Set Type</Text>
          {SET_TYPE_ORDER.map(t => {
            const cfg    = SET_TYPES[t];
            const active = t === current;
            return (
              <Pressable
                key={t}
                style={[stmS.row, active && { backgroundColor: cfg.color + '18' }]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onSelect(t); }}
              >
                <View style={[stmS.badge, { backgroundColor: cfg.color + '22', borderColor: cfg.color + '70' }]}>
                  <Text style={[stmS.badgeText, { color: cfg.color }]}>{t}</Text>
                </View>
                <View style={stmS.rowInfo}>
                  <Text style={stmS.rowLabel}>{cfg.label}</Text>
                  <Text style={stmS.rowDesc}>{cfg.desc}</Text>
                </View>
                {active && <Ionicons name="checkmark" size={18} color={cfg.color} />}
              </Pressable>
            );
          })}
          <Pressable
            style={({ pressed }) => [stmS.cancelRow, pressed && { opacity: 0.6 }]}
            onPress={onClose}
            accessibilityRole="button"
          >
            <Text style={stmS.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const stmS = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    paddingHorizontal: 16, paddingBottom: 40,
  },
  card: {
    backgroundColor: '#0d1829',
    borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingTop: 16, paddingBottom: 8, overflow: 'hidden',
  },
  title:    { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.4, marginBottom: 8, paddingHorizontal: 18 },
  row:      { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13, paddingHorizontal: 18 },
  badge:    { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  badgeText:{ fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  rowInfo:  { flex: 1 },
  rowLabel: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  rowDesc:  { fontSize: 12, color: 'rgba(255,255,255,0.60)', marginTop: 2 },
  cancelRow: {
    alignItems: 'center', paddingVertical: 14, marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.10)',
  },
  cancelText: { fontSize: 15, fontWeight: '700', color: 'rgba(255,255,255,0.55)' },
});

// ─── RIR Tooltip ──────────────────────────────────────────────────────────────

const RIR_TOOLTIP_LINES = [
  { label: '0',  desc: 'Could not do another rep — true failure' },
  { label: '1',  desc: 'Had 1 rep left in the tank' },
  { label: '2',  desc: 'Could have done 2 more (recommended for beginners)' },
  { label: '3+', desc: 'Plenty left — increase weight next time' },
];

function RIRInfoModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={rirInfoS.backdrop}>
          <TouchableWithoutFeedback>
            <View style={rirInfoS.card}>
              <View style={rirInfoS.headerRow}>
                <Text style={rirInfoS.title}>RIR — Reps In Reserve</Text>
                <Pressable onPress={onClose} style={rirInfoS.closeBtn}>
                  <Ionicons name="close" size={16} color="rgba(255,255,255,0.45)" />
                </Pressable>
              </View>
              <Text style={rirInfoS.subtitle}>
                How many more reps could you do before failure?
              </Text>
              <View style={rirInfoS.list}>
                {RIR_TOOLTIP_LINES.map(row => (
                  <View key={row.label} style={rirInfoS.listRow}>
                    <View style={rirInfoS.numBadge}>
                      <Text style={rirInfoS.numText}>{row.label}</Text>
                    </View>
                    <Text style={rirInfoS.listDesc}>{row.desc}</Text>
                  </View>
                ))}
              </View>
              <View style={rirInfoS.tipBox}>
                <Ionicons name="bulb-outline" size={13} color="#ffd93d" style={{ marginTop: 1 }} />
                <Text style={rirInfoS.tipText}>
                  Beginners: aim for 2–3 RIR on every working set to build good habits safely.
                </Text>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const rirInfoS = StyleSheet.create({
  backdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  card: {
    width: '100%', backgroundColor: '#0d1829',
    borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    padding: 20,
  },
  headerRow:  { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  title:      { flex: 1, fontSize: 16, fontWeight: '800', color: '#ffffff' },
  closeBtn:   { padding: 4 },
  subtitle:   { fontSize: 13, color: 'rgba(255,255,255,0.60)', marginBottom: 16, lineHeight: 18 },
  list:       { gap: 10, marginBottom: 16 },
  listRow:    { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  numBadge: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: 'rgba(74,144,226,0.18)', borderWidth: 1, borderColor: 'rgba(74,144,226,0.35)',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  numText:  { fontSize: 11, fontWeight: '800', color: '#4a90e2' },
  listDesc: { flex: 1, fontSize: 13, color: 'rgba(255,255,255,0.65)', lineHeight: 18, paddingTop: 4 },
  tipBox: {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start',
    backgroundColor: 'rgba(255,217,61,0.08)',
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,217,61,0.20)',
    padding: 12,
  },
  tipText: { flex: 1, fontSize: 12, color: 'rgba(255,217,61,0.80)', lineHeight: 17 },
});

// ─── RIR Control ───────────────────────────────────────────────────────────────

function RIRRow({
  value, color, onChange,
}: { value: number; color: string; onChange: (v: number) => void }) {
  const [infoVisible, setInfoVisible] = useState(false);

  return (
    <>
      <RIRInfoModal visible={infoVisible} onClose={() => setInfoVisible(false)} />
      <View style={rirS.row}>
        <Pressable
          style={rirS.labelWrap}
          onPress={() => setInfoVisible(true)}
          hitSlop={8}
        >
          <Text style={rirS.label}>RIR</Text>
          <Ionicons name="help-circle-outline" size={12} color="rgba(255,255,255,0.28)" />
        </Pressable>
        <View style={rirS.dots}>
          {[0, 1, 2, 3, 4, 5].map(v => {
            const active = v === value;
            return (
              <Pressable
                key={v}
                style={[
                  rirS.dot,
                  active
                    ? { backgroundColor: color, borderColor: color }
                    : { backgroundColor: 'transparent', borderColor: 'rgba(255,255,255,0.18)' },
                ]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onChange(v); }}
              >
                <Text style={[rirS.dotText, { color: active ? '#fff' : 'rgba(255,255,255,0.40)' }]}>{v}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={rirS.desc} numberOfLines={1}>{RIR_LABELS[value]}</Text>
      </View>
    </>
  );
}

const rirS = StyleSheet.create({
  row:       { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10 },
  labelWrap: { flexDirection: 'row', alignItems: 'center', gap: 3, width: 36 },
  label:     { fontSize: 10, fontWeight: '800', color: 'rgba(255,255,255,0.50)', letterSpacing: 1 },
  dots:      { flexDirection: 'row', gap: 5 },
  dot:       { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dotText:   { fontSize: 11, fontWeight: '700' },
  desc:      { flex: 1, fontSize: 11, color: 'rgba(255,255,255,0.50)', fontWeight: '600', textAlign: 'right' },
});

/** Heaviest weight in a set, counting the right side for one-sided exercises. */
const setTop = (ex: WorkoutExercise, s: WorkSet) => topWeight(s.weight, ex.unilateral ? s.rWeight : undefined);

// ─── Live timers (only these re-render every second) ───────────────────────────

function RestTimer({ since }: { since: number }) {
  useWorkoutSeconds();
  return <Text style={srS.restText}>{fmtRest(Date.now() - since)}</Text>;
}

function WorkoutClock({ style }: { style: object }) {
  const seconds = useWorkoutSeconds();
  return <Text style={style}>{fmtDuration(seconds)}</Text>;
}

// ─── Set Row ───────────────────────────────────────────────────────────────────

function SetRow({
  set, index, prevDoneAt, bestCompletedWeight, templatePrevWeight,
  ghostWeight, ghostReps, unilateral,
  onUpdate, onDelete, onComplete, onTypePress,
}: {
  set:                  WorkSet;
  index:                number;
  prevDoneAt:           number | null;
  bestCompletedWeight:  number;
  templatePrevWeight:   number;
  ghostWeight:          string;
  ghostReps:            string;
  unilateral:           boolean;
  onUpdate:             (changes: Partial<WorkSet>) => void;
  onDelete:             () => void;
  onComplete:           () => void;
  onTypePress:          () => void;
}) {
  const cfg = SET_TYPES[set.type];
  const refBest = Math.max(bestCompletedWeight, templatePrevWeight);

  return (
    <View style={srS.wrapper}>
      <View style={[srS.row, set.done && srS.rowDone]}>
        <Text style={srS.setNum}>{index + 1}</Text>

        <Pressable
          style={[srS.typeBadge, { backgroundColor: cfg.color + '1e', borderColor: cfg.color + '65' }]}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onTypePress(); }}
        >
          <Text style={[srS.typeText, { color: cfg.color }]}>{set.type}</Text>
        </Pressable>

        {(() => {
          // PR badge: compare the heaviest side against the best so far
          const current = topWeight(set.weight, unilateral ? set.rWeight : undefined);
          const badge = refBest > 0 && current > refBest
            ? <Text style={srS.prBadge}>🏆 +{(current - refBest).toFixed(refBest % 1 === 0 && current % 1 === 0 ? 0 : 1)} lbs PR</Text>
            : refBest > 0 && current === refBest
              ? <Text style={srS.prMatch}>= Best</Text>
              : null;

          const weightInput = (side: 'L' | 'R') => {
            const value = side === 'R' ? set.rWeight ?? '' : set.weight;
            // Right side hints at the left side's weight (usually the same dumbbell)
            const hint  = side === 'R' ? (set.weight || ghostWeight) : ghostWeight;
            return (
              <View style={srS.inputLine}>
                <TextInput
                  style={[srS.input, set.done && srS.inputDone]}
                  value={value}
                  onChangeText={w => onUpdate(side === 'R' ? { rWeight: w } : { weight: w })}
                  keyboardType="decimal-pad"
                  inputAccessoryViewID={DONE_BAR_ID}
                  placeholder={hint || '0'}
                  placeholderTextColor={hint ? 'rgba(255,255,255,0.38)' : 'rgba(255,255,255,0.18)'}
                  editable={!set.done}
                  selectTextOnFocus
                />
                <Text style={srS.inputUnit}>lbs</Text>
              </View>
            );
          };

          const repsInput = (side: 'L' | 'R') => {
            const value = side === 'R' ? set.rReps ?? '' : set.reps;
            const hint  = side === 'R' ? (set.reps || ghostReps) : ghostReps;
            return (
              <View style={srS.repsLine}>
                <TextInput
                  style={[srS.input, set.done && srS.inputDone]}
                  value={value}
                  onChangeText={r => onUpdate(side === 'R' ? { rReps: r } : { reps: r })}
                  keyboardType="number-pad"
                  inputAccessoryViewID={DONE_BAR_ID}
                  placeholder={hint || '0'}
                  placeholderTextColor={hint ? 'rgba(255,255,255,0.38)' : 'rgba(255,255,255,0.18)'}
                  editable={!set.done}
                  selectTextOnFocus
                />
                <Text style={srS.inputUnit}>reps</Text>
              </View>
            );
          };

          if (!unilateral) {
            return (
              <>
                <View style={srS.weightCol}>
                  {badge}
                  {weightInput('L')}
                </View>
                <View style={srS.repsCol}>{repsInput('L')}</View>
              </>
            );
          }

          return (
            <View style={srS.sidesCol}>
              {badge}
              {(['L', 'R'] as const).map(side => (
                <View key={side} style={srS.sideRow}>
                  <View style={[srS.sideTag, { borderColor: cfg.color + '65' }]}>
                    <Text style={[srS.sideTagText, { color: cfg.color }]}>{side}</Text>
                  </View>
                  <View style={srS.sideWeight}>{weightInput(side)}</View>
                  <View style={srS.sideReps}>{repsInput(side)}</View>
                </View>
              ))}
            </View>
          );
        })()}

        {/* Rest timer */}
        <View style={srS.restWrap}>
          {set.done ? (
            <Text style={srS.doneLabel}>Done</Text>
          ) : prevDoneAt ? (
            <RestTimer since={prevDoneAt} />
          ) : null}
        </View>

        {!set.done && (
          <Pressable
            style={({ pressed }) => [srS.deleteBtn, pressed && { opacity: 0.5 }]}
            hitSlop={6}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onDelete(); }}
          >
            <Ionicons name="trash-outline" size={13} color="rgba(255,255,255,0.22)" />
          </Pressable>
        )}

        <Pressable
          style={[srS.checkBtn, set.done && { backgroundColor: '#3ecf8e', borderColor: '#3ecf8e' }]}
          onPress={() => {
            if (!set.done) {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              onComplete();
            } else {
              // Tap again to undo — reopens the set for editing
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onUpdate({ done: false, doneAt: null });
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={set.done ? 'Mark set as not done' : 'Mark set as done'}
        >
          {set.done ? (
            <Reanimated.View key="done" entering={ZoomIn.springify().damping(11).stiffness(260)}>
              <Ionicons name="checkmark" size={22} color="#ffffff" />
            </Reanimated.View>
          ) : (
            <Ionicons name="checkmark-outline" size={20} color="rgba(255,255,255,0.55)" />
          )}
        </Pressable>
      </View>

      {!set.done && (
        <View style={srS.rirContainer}>
          <RIRRow value={set.rir} color={cfg.color} onChange={r => onUpdate({ rir: r })} />
        </View>
      )}
    </View>
  );
}

const srS = StyleSheet.create({
  wrapper:   { marginBottom: 2 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 10, paddingTop: 10, paddingBottom: 10,
  },
  rowDone:    { borderColor: 'rgba(62,207,142,0.25)', backgroundColor: 'rgba(62,207,142,0.06)' },
  setNum:     { width: 16, fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.50)', textAlign: 'center' },
  typeBadge:  { width: 38, height: 34, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  typeText:   { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },

  weightCol:  { flex: 1, alignItems: 'center', gap: 2 },
  prBadge:    { fontSize: 10, fontWeight: '800', color: '#00c853', letterSpacing: 0.4 },
  prMatch:    { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.60)', letterSpacing: 0.4 },
  inputLine:  { flexDirection: 'row', alignItems: 'baseline', gap: 2 },

  repsCol:    { flex: 1, alignItems: 'center' },
  repsLine:   { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 2 },

  // One-sided (L / R) sets
  sidesCol:   { flex: 2, gap: 6, alignItems: 'stretch' },
  sideRow:    { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sideTag:    { width: 20, height: 20, borderRadius: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sideTagText:{ fontSize: 10, fontWeight: '900' },
  sideWeight: { flex: 1, alignItems: 'center' },
  sideReps:   { flex: 1, alignItems: 'center' },

  input:      { minWidth: 36, fontSize: 20, fontWeight: '800', color: '#ffffff', textAlign: 'center', padding: 0 },
  inputDone:  { color: 'rgba(255,255,255,0.60)' },
  inputUnit:  { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)' },

  restWrap:   { width: 38, alignItems: 'center' },
  restText:   { fontSize: 11, fontWeight: '700', color: '#ffd93d' },
  doneLabel:  { fontSize: 10, fontWeight: '700', color: '#3ecf8e' },

  deleteBtn:  { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },

  checkBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center', justifyContent: 'center',
  },
  rirContainer: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 12, marginTop: 2,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
  },
});

// ─── Exercise Block ────────────────────────────────────────────────────────────

function ExerciseBlock({
  ex,
  onSetUpdate, onSetDelete, onSetComplete, onSetTypePress, onAddSet, onRemoveExercise, onPR,
  onToggleUnilateral, outline,
}: {
  ex:               WorkoutExercise;
  onSetUpdate:      (setId: string, changes: Partial<WorkSet>) => void;
  onSetDelete:      (setId: string) => void;
  onSetComplete:    (setId: string) => void;
  onSetTypePress:   (setId: string) => void;
  onAddSet:         () => void;
  onRemoveExercise: () => void;
  onPR?:            (exerciseName: string, diff: string) => void;
  onToggleUnilateral: () => void;
  /** Link Up group colour for the card's outline. */
  outline?: string;
}) {
  const unilateral = !!ex.unilateral;
  const color     = MUSCLE_COLOR[ex.muscle] ?? '#4a90e2';
  const doneCount = ex.sets.filter(s => s.done).length;

  const bestCompletedWeight = Math.max(
    0,
    ...ex.sets.filter(s => s.done).map(s => topWeight(s.weight, unilateral ? s.rWeight : undefined)),
  );

  const templatePrevWeight = parseFloat(ex.prevWeight) || 0;

  const handleSetComplete = (setId: string) => {
    const set = ex.sets.find(s => s.id === setId);
    const lastOne = ex.sets.filter(s => !s.done).length === 1 && set && !set.done;
    if (lastOne) setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), 120);
    if (set && onPR) {
      const w       = topWeight(set.weight, unilateral ? (set.rWeight || set.weight) : undefined);
      const refBest = Math.max(bestCompletedWeight, templatePrevWeight);
      if (refBest > 0 && w > refBest) {
        onPR(ex.name, (w - refBest).toFixed(refBest % 1 === 0 && w % 1 === 0 ? 0 : 1));
      }
    }
    onSetComplete(setId);
  };

  const getPrevDoneAt = (idx: number): number | null => {
    for (let i = idx - 1; i >= 0; i--) {
      if (ex.sets[i].done && ex.sets[i].doneAt) return ex.sets[i].doneAt as number;
    }
    return null;
  };

  const hasPrevRef = ex.prevWeight || ex.prevReps;

  return (
    <View style={[ebS.block, outline ? {
      borderColor: outline + '80', shadowColor: outline, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 0 },
    } : null]}>
      <View style={ebS.header}>
        <View style={[ebS.muscleDot, { backgroundColor: color }]} />
        <View style={ebS.headerInfo}>
          <Text style={ebS.name}>{ex.name}</Text>
          <Text style={[ebS.muscle, { color }]}>{ex.muscle}</Text>
          {hasPrevRef ? (
            <Text style={ebS.prevRef}>
              Prev: {ex.prevWeight ? `${ex.prevWeight} lbs` : '—'} × {ex.prevReps || '—'} reps
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onToggleUnilateral(); }}
          style={({ pressed }) => [
            ebS.sideToggle,
            unilateral && { backgroundColor: color + '22', borderColor: color + '70' },
            pressed && { opacity: 0.7 },
          ]}
          hitSlop={6}
          accessibilityRole="switch"
          accessibilityState={{ checked: unilateral }}
          accessibilityLabel="Log left and right sides separately"
        >
          <Text style={[ebS.sideToggleText, unilateral && { color }]}>L/R</Text>
        </Pressable>
        <Text style={ebS.setCount}>{doneCount}/{ex.sets.length} sets</Text>
        <Pressable
          style={ebS.removeBtn}
          onPress={() => Alert.alert(
            'Remove exercise?',
            `Remove ${ex.name} and all its sets?`,
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Remove', style: 'destructive', onPress: onRemoveExercise },
            ],
          )}
        >
          <Ionicons name="close" size={16} color="rgba(255,255,255,0.30)" />
        </Pressable>
      </View>

      <View style={ebS.colLabels}>
        <Text style={[ebS.colLabel, { width: 18 }]}>#</Text>
        <Text style={[ebS.colLabel, { width: 40 }]}>TYPE</Text>
        <Text style={[ebS.colLabel, { flex: 1 }]}>WEIGHT</Text>
        <Text style={[ebS.colLabel, { flex: 1 }]}>REPS</Text>
        <Text style={[ebS.colLabel, { width: 46 }]}>REST</Text>
        <Text style={[ebS.colLabel, { width: 38 }]}>✓</Text>
      </View>

      <View style={ebS.setList}>
        {ex.sets.map((set, idx) => (
          <SetRow
            key={set.id}
            set={set}
            index={idx}
            prevDoneAt={getPrevDoneAt(idx)}
            bestCompletedWeight={bestCompletedWeight}
            templatePrevWeight={templatePrevWeight}
            ghostWeight={ex.prevWeight}
            ghostReps={ex.prevReps}
            unilateral={unilateral}
            onUpdate={changes => onSetUpdate(set.id, changes)}
            onDelete={() => onSetDelete(set.id)}
            onComplete={() => handleSetComplete(set.id)}
            onTypePress={() => onSetTypePress(set.id)}
          />
        ))}
      </View>

      <Pressable
        style={({ pressed }) => [ebS.addSetBtn, pressed && { opacity: 0.7 }]}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onAddSet(); }}
      >
        <Ionicons name="add" size={16} color={color} />
        <Text style={[ebS.addSetText, { color }]}>Add Set</Text>
      </Pressable>
    </View>
  );
}

const ebS = StyleSheet.create({
  block: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    marginBottom: 14, overflow: 'hidden',
  },
  header: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10,
  },
  muscleDot:  { width: 10, height: 10, borderRadius: 5, flexShrink: 0, marginTop: 4 },
  headerInfo: { flex: 1 },
  name:       { fontSize: 16, fontWeight: '800', color: '#ffffff' },
  muscle:     { fontSize: 11, fontWeight: '700', marginTop: 1 },
  prevRef:    { fontSize: 10, color: 'rgba(255,255,255,0.50)', marginTop: 3, fontWeight: '600' },
  setCount:   { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.50)', marginTop: 2 },
  sideToggle: {
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginTop: 1,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', backgroundColor: 'rgba(255,255,255,0.04)',
  },
  sideToggleText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: 'rgba(255,255,255,0.60)' },
  removeBtn: {
    width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  colLabels: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    paddingHorizontal: 10, paddingBottom: 6,
  },
  colLabel:   { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 1, textAlign: 'center' },
  setList:    { paddingHorizontal: 8, gap: 4 },
  addSetBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 13,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)', marginTop: 10,
  },
  addSetText: { fontSize: 13, fontWeight: '700' },
});

// ─── Create Custom Exercise Modal ──────────────────────────────────────────────

// Same groups the exercise list filters by, so custom exercises appear under the right chip
const MUSCLES_LIST = MUSCLE_GROUPS.filter(m => m !== 'All');

/** Older custom exercises used specific muscles — map them onto the list's groups. */
const MUSCLE_ALIASES: Record<string, Exercise['muscle']> = {
  Biceps: 'Arms', Triceps: 'Arms', Forearms: 'Arms',
  Glutes: 'Legs', Quads: 'Legs', Hamstrings: 'Legs', Calves: 'Legs',
};
const toMuscleGroup = (m: string | undefined): Exercise['muscle'] =>
  MUSCLE_ALIASES[m ?? ''] ?? ((MUSCLES_LIST as readonly string[]).includes(m ?? '') ? m as Exercise['muscle'] : 'Core');

function CreateExerciseModal({
  visible, onClose, onCreated, onDismissed,
}: {
  visible:   boolean;
  onClose:   () => void;
  onCreated: (ex: Exercise) => void;
  /** iOS: fires once the sheet has fully closed. */
  onDismissed?: () => void;
}) {
  const { userId } = useAuth();
  const [name,   setName]   = useState('');
  const [muscle, setMuscle] = useState('Chest');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) { setName(''); setMuscle('Chest'); }
  }, [visible]);

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      const row = await insertCustomExercise({
        user_id:              userId ?? '',
        name:                 trimmed,
        primary_muscle_group: muscle,
        equipment_type:       'Other',
        notes:                '',
      });
      onCreated({
        id:         row.id,
        name:       row.name,
        muscle:     toMuscleGroup(row.primary_muscle_group ?? muscle),
        secondary:  '',
        difficulty: 'Beginner',
        isCustom:   true,
      });
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message ?? JSON.stringify(err);
      console.error('[insertCustomExercise]', err);
      Alert.alert('Save Error', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose} onDismiss={onDismissed}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={cemS.overlay}>
          <View style={cemS.sheet}>
            <Text style={cemS.title}>New Custom Exercise</Text>

            <Text style={cemS.fieldLabel}>Name</Text>
            <TextInput
              style={cemS.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Cable Fly Variation"
              placeholderTextColor="rgba(255,255,255,0.22)"
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="done"
            />

            <Text style={cemS.fieldLabel}>Muscle Group</Text>
            <ScrollView
              horizontal showsHorizontalScrollIndicator={false}
              style={cemS.muscleScroll} contentContainerStyle={cemS.muscleRow}
            >
              {MUSCLES_LIST.map(m => {
                const active = m === muscle;
                const mc     = MUSCLE_COLOR[m] ?? '#4a90e2';
                return (
                  <Pressable
                    key={m}
                    style={[cemS.pill, active && { backgroundColor: mc + '28', borderColor: mc }]}
                    onPress={() => setMuscle(m)}
                  >
                    <Text style={[cemS.pillText, { color: active ? mc : 'rgba(255,255,255,0.45)' }]}>{m}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={cemS.btnRow}>
              <Pressable style={cemS.cancelBtn} onPress={onClose}>
                <Text style={cemS.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[cemS.saveBtn, (!name.trim() || saving) && { opacity: 0.5 }]}
                onPress={handleSave}
                disabled={!name.trim() || saving}
              >
                <Text style={cemS.saveText}>{saving ? 'Saving…' : 'Add Exercise'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const cemS = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0d1829',
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    padding: 24, paddingBottom: 40,
  },
  title:        { fontSize: 18, fontWeight: '800', color: '#ffffff', marginBottom: 20 },
  fieldLabel:   { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.2, marginBottom: 8 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 14, paddingVertical: 13,
    fontSize: 15, color: '#ffffff', marginBottom: 20,
  },
  muscleScroll: { marginBottom: 24 },
  muscleRow:    { gap: 8, alignItems: 'center' },
  pill: {
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 20, borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)',
  },
  pillText:   { fontSize: 13, fontWeight: '700' },
  btnRow:     { flexDirection: 'row', gap: 12 },
  cancelBtn: {
    flex: 1, paddingVertical: 15, borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
  },
  cancelText: { fontSize: 15, fontWeight: '700', color: 'rgba(255,255,255,0.55)' },
  saveBtn: {
    flex: 2, paddingVertical: 15, borderRadius: 14,
    backgroundColor: '#4a90e2',
    alignItems: 'center', justifyContent: 'center',
  },
  saveText:   { fontSize: 15, fontWeight: '800', color: '#ffffff' },
});

// ─── Exercise Picker ───────────────────────────────────────────────────────────

function ExercisePicker({
  visible, onAdd, onClose, favorites, onToggleFavorite,
}: {
  visible:          boolean;
  onAdd:            (ex: Exercise) => void;
  onClose:          () => void;
  favorites:        Set<string>;
  onToggleFavorite: (id: string) => void;
}) {
  const { userId: pickerUserId } = useAuth();
  const [query,          setQuery]          = useState('');
  const [filter,         setFilter]         = useState<MuscleGroup>('All');
  const [customExs,      setCustomExs]      = useState<Exercise[]>([]);
  const [createVisible,  setCreateVisible]  = useState(false);
  const pendingCreatedRef = useRef<Exercise | null>(null);

  const refreshCustom = useCallback(() => {
    if (!pickerUserId) return;
    fetchCustomExercises(pickerUserId)
      .then(rows => setCustomExs(
        rows.map(r => ({
          id:         r.id,
          name:       r.name,
          muscle:     toMuscleGroup(r.primary_muscle_group),
          secondary:  r.notes ?? '',
          difficulty: 'Beginner' as const,
          isCustom:   true,
        })),
      ))
      .catch(() => {});
  }, [pickerUserId]);

  useEffect(() => {
    if (visible) {
      setQuery('');
      setFilter('All');
      refreshCustom();
    }
  }, [visible, refreshCustom]);

  const allExercises = useMemo(() => [...customExs, ...EXERCISES], [customExs]);

  const favoriteExercises = useMemo(
    () => allExercises.filter(e => favorites.has(e.id)),
    [allExercises, favorites],
  );

  const filtered = useMemo(() => {
    const pool = filter === 'All' ? allExercises : allExercises.filter(e => e.muscle === filter);
    const q    = query.trim().toLowerCase();
    return q ? pool.filter(e => e.name.toLowerCase().includes(q) || e.muscle.toLowerCase().includes(q)) : pool;
  }, [query, filter, allExercises]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={epS.root}>
        <AppBackground />
        <SafeAreaView style={epS.safe}>

          <View style={epS.backWrap}>
            <BackButton label="Back" onPress={onClose} />
          </View>

          <View style={epS.searchRow}>
            <Ionicons name="search-outline" size={17} color="rgba(255,255,255,0.35)" />
            <TextInput
              style={epS.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search exercises..."
              placeholderTextColor="rgba(255,255,255,0.22)"
              selectionColor="#4a90e2"
              clearButtonMode="while-editing"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
          </View>

          <ScrollView
            horizontal showsHorizontalScrollIndicator={false}
            style={epS.filterScroll} contentContainerStyle={epS.filterContent}
          >
            {MUSCLE_GROUPS.map(mg => {
              const active = filter === mg;
              const color  = MUSCLE_COLOR[mg];
              return (
                <Pressable
                  key={mg}
                  style={[
                    epS.filterPill,
                    active
                      ? { backgroundColor: color + '28', borderColor: color + '80', borderWidth: 1.5 }
                      : { backgroundColor: 'rgba(0,0,0,0.40)', borderColor: 'rgba(255,255,255,0.12)', borderWidth: 1 },
                  ]}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setFilter(mg); }}
                >
                  <Text style={[epS.filterText, { color: active ? color : 'rgba(255,255,255,0.45)' }]}>{mg}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView
            style={epS.scroll}
            contentContainerStyle={epS.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {favoriteExercises.length > 0 && !query && (
              <>
                <View style={epS.sectionHeader}>
                  <Ionicons name="heart" size={12} color="#ff6b6b" />
                  <Text style={epS.sectionTitle}>FAVORITES</Text>
                </View>
                {favoriteExercises.map(ex => (
                  <PickerRow
                    key={`fav-${ex.id}`}
                    exercise={ex}
                    isFavorite
                    onAdd={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onAdd(ex); }}
                    onToggleFavorite={pickerUserId ? () => onToggleFavorite(ex.id) : undefined}
                  />
                ))}
                <View style={epS.divider} />
                <View style={epS.sectionHeader}>
                  <Text style={epS.sectionTitle}>ALL EXERCISES</Text>
                </View>
              </>
            )}

            {filtered.length === 0 ? (
              <View style={epS.empty}>
                <Ionicons name="search-outline" size={32} color="rgba(255,255,255,0.15)" />
                <Text style={epS.emptyText}>No exercises found</Text>
              </View>
            ) : (
              filtered.map(ex => (
                <PickerRow
                  key={ex.id}
                  exercise={ex}
                  isFavorite={favorites.has(ex.id)}
                  onAdd={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onAdd(ex); }}
                  onToggleFavorite={pickerUserId ? () => onToggleFavorite(ex.id) : undefined}
                />
              ))
            )}

            {/* Create custom exercise */}
            <Pressable
              style={({ pressed }) => [epS.createBtn, pressed && { opacity: 0.75 }]}
              onPress={() => {
                if (!pickerUserId) { onClose(); requireAccount(pickerUserId, 'exercise', { afterModal: true }); return; }
                setCreateVisible(true);
              }}
            >
              <Ionicons name="add-circle-outline" size={20} color="#a78bfa" />
              <Text style={epS.createText}>Create Custom Exercise</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </View>

      <CreateExerciseModal
        visible={createVisible}
        onClose={() => setCreateVisible(false)}
        onCreated={ex => {
          refreshCustom();
          // Close this sheet first and add the exercise only after it has fully
          // closed: dismissing two stacked iOS modals at once leaves a black screen.
          if (Platform.OS === 'ios') {
            pendingCreatedRef.current = ex;
            setCreateVisible(false);
          } else {
            setCreateVisible(false);
            onAdd(ex);
          }
        }}
        onDismissed={() => {
          const ex = pendingCreatedRef.current;
          pendingCreatedRef.current = null;
          if (ex) onAdd(ex);
        }}
      />
    </Modal>
  );
}

function PickerRow({
  exercise, isFavorite, onAdd, onToggleFavorite,
}: {
  exercise: Exercise; isFavorite: boolean;
  onAdd: () => void; onToggleFavorite?: () => void;
}) {
  const muscleColor = MUSCLE_COLOR[exercise.muscle];
  const diffColor   = DIFF_COLOR[exercise.difficulty];
  return (
    <View style={prS.row}>
      <View style={[prS.dot, { backgroundColor: muscleColor }]} />
      <View style={prS.info}>
        <Text style={prS.name}>{exercise.name}</Text>
        <View style={prS.tags}>
          <View style={[prS.muscleTag, { backgroundColor: muscleColor + '20', borderColor: muscleColor + '50' }]}>
            <Text style={[prS.muscleTagText, { color: muscleColor }]}>{exercise.muscle}</Text>
          </View>
          {exercise.isCustom ? (
            <View style={prS.customTag}>
              <Text style={prS.customTagText}>Custom</Text>
            </View>
          ) : (
            <View style={[prS.diffTag, { backgroundColor: diffColor + '18' }]}>
              <Text style={[prS.diffTagText, { color: diffColor }]}>{exercise.difficulty}</Text>
            </View>
          )}
          {exercise.secondary ? (
            <Text style={prS.secondary} numberOfLines={1}>{exercise.secondary}</Text>
          ) : null}
        </View>
      </View>
      {onToggleFavorite && (
        <Pressable
          style={prS.heartBtn}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onToggleFavorite(); }}
        >
          <Ionicons
            name={isFavorite ? 'heart' : 'heart-outline'}
            size={20}
            color={isFavorite ? '#ff6b6b' : 'rgba(255,255,255,0.28)'}
          />
        </Pressable>
      )}
      <Pressable style={prS.addBtn} onPress={onAdd}>
        <Ionicons name="add" size={20} color="#4a90e2" />
      </Pressable>
    </View>
  );
}

const epS = StyleSheet.create({
  root:          { flex: 1 },
  safe:          { flex: 1 },
  backWrap:      { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14 },
  searchRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: 'rgba(0,0,0,0.45)',
    marginHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12,
  },
  searchInput:   { flex: 1, fontSize: 15, color: '#ffffff', padding: 0 },
  filterScroll:  { maxHeight: 44, marginBottom: 12 },
  filterContent: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  filterPill:    { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20 },
  filterText:    { fontSize: 13, fontWeight: '700' },
  scroll:        { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 40 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, marginTop: 4 },
  sectionTitle:  { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.5 },
  divider:       { height: 1, backgroundColor: 'rgba(255,255,255,0.07)', marginVertical: 12 },
  empty:         { alignItems: 'center', paddingVertical: 60, gap: 12 },
  emptyText:     { fontSize: 14, color: 'rgba(255,255,255,0.50)' },
  createBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    marginTop: 20, paddingVertical: 16,
    backgroundColor: 'rgba(167,139,250,0.10)',
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(167,139,250,0.25)',
  },
  createText: { fontSize: 14, fontWeight: '700', color: '#a78bfa' },
});

const prS = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  dot:           { width: 10, height: 10, borderRadius: 5, flexShrink: 0 },
  info:          { flex: 1, gap: 4 },
  name:          { fontSize: 14, fontWeight: '700', color: '#ffffff' },
  tags:          { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  muscleTag:     { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 20, borderWidth: 1 },
  muscleTagText: { fontSize: 10, fontWeight: '700' },
  diffTag:       { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 20 },
  diffTagText:   { fontSize: 10, fontWeight: '600' },
  secondary:     { fontSize: 10, color: 'rgba(255,255,255,0.50)' },
  customTag:     { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 20, backgroundColor: 'rgba(167,139,250,0.18)' },
  customTagText: { fontSize: 10, fontWeight: '700', color: '#a78bfa' },
  heartBtn:      { padding: 8 },
  addBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(74,144,226,0.14)',
    borderWidth: 1, borderColor: 'rgba(74,144,226,0.35)',
    alignItems: 'center', justifyContent: 'center',
  },
});

// ─── Workout Summary ───────────────────────────────────────────────────────────

interface SummaryData {
  exercises:   WorkoutExercise[];
  seconds:     number;
  workoutName: string;
  totalVolume: number;
}

function WorkoutSummary({
  data, onDone,
}: {
  data:   SummaryData;
  onDone: () => void;
}) {
  const { userId: summaryUserId } = useAuth();
  const [tplModalVisible, setTplModalVisible] = useState(false);
  const [tplName,         setTplName]         = useState(data.workoutName);
  const [tplSaving,       setTplSaving]       = useState(false);
  const [tplSaved,        setTplSaved]        = useState(false);

  const { exercises, seconds, workoutName, totalVolume } = data;

  // Count PRs: any completed set whose weight > ex.prevWeight (template ref)
  const prCount = exercises.reduce((n, ex) => {
    const prev = parseFloat(ex.prevWeight) || 0;
    if (prev === 0) return n;
    const hasPR = ex.sets.some(s => s.done && setTop(ex, s) > prev);
    return hasPR ? n + 1 : n;
  }, 0);

  const totalDoneSets = exercises.reduce((n, ex) => n + ex.sets.filter(s => s.done).length, 0);
  const avgRest       = avgRestSec(exercises);
  const motText       = motivationalText(exercises, prCount);

  const handleSaveTemplate = async () => {
    const trimmed = tplName.trim();
    if (!trimmed) return;
    setTplSaving(true);
    try {
      const exPayload = exercises.map((ex, i) => {
        const doneSets = ex.sets.filter(s => s.done);
        const best     = doneSets.reduce<WorkSet | null>((b, s) => {
          if (!b) return s;
          return setTop(ex, s) >= setTop(ex, b) ? s : b;
        }, null);
        return {
          exerciseId: ex.exId,
          name:       ex.name,
          muscle:     ex.muscle,
          prevWeight: best ? setTop(ex, best) : 0,
          prevReps:   parseInt(best?.reps ?? '')     || 0,
          sortOrder:  i,
          unilateral: !!ex.unilateral,
        };
      });
      await saveWorkoutTemplate(summaryUserId ?? '', trimmed, exPayload);
      setTplSaved(true);
      setTplModalVisible(false);
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message ?? JSON.stringify(err);
      console.error('[saveWorkoutTemplate]', err);
      Alert.alert('Save Error', msg);
    } finally {
      setTplSaving(false);
    }
  };

  return (
    <View style={smS.root}>
      <AppBackground />
      <SafeAreaView style={smS.safe}>
        <ScrollView
          style={smS.scroll}
          contentContainerStyle={smS.content}
          showsVerticalScrollIndicator={false}
        >
          {/* ── Motivational header ─────────────────────────────────────── */}
          <View style={smS.heroSection}>
            <Text style={smS.heroEmoji}>{prCount > 0 ? '🏆' : '💪'}</Text>
            <Text style={smS.heroTitle}>{workoutName}</Text>
            <Text style={smS.heroMotiv}>{motText}</Text>
          </View>

          {/* ── Stats row ───────────────────────────────────────────────── */}
          <View style={smS.statsCard}>
            <LinearGradient
              colors={['rgba(74,144,226,0.08)', 'rgba(0,0,0,0)']}
              start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFill} pointerEvents="none"
            />
            {[
              { val: fmtDuration(seconds),   label: 'Duration'  },
              { val: fmtVolume(totalVolume),  label: 'Volume'    },
              { val: String(totalDoneSets),   label: 'Sets'      },
              { val: String(exercises.length),label: 'Exercises' },
            ].map((item, i, arr) => (
              <View key={item.label} style={smS.statGroup}>
                <Text style={smS.statVal}>{item.val}</Text>
                <Text style={smS.statLabel}>{item.label}</Text>
                {i < arr.length - 1 && <View style={smS.statDiv} />}
              </View>
            ))}
          </View>

          {/* ── Fun comparison ──────────────────────────────────────────── */}
          {totalVolume > 0 && (
            <Text style={smS.funCompare}>
              That's {funComparison(totalVolume)} lifted today.
            </Text>
          )}

          {/* ── Rest average ────────────────────────────────────────────── */}
          {avgRest !== null && (
            <View style={smS.restRow}>
              <Ionicons name="timer-outline" size={14} color="rgba(255,255,255,0.35)" />
              <Text style={smS.restText}>
                Avg rest between sets: {fmtRest(avgRest * 1000)}
              </Text>
            </View>
          )}

          {/* ── Exercise breakdown ──────────────────────────────────────── */}
          <Text style={smS.breakdownTitle}>EXERCISE BREAKDOWN</Text>
          {exercises.map(ex => {
            const color    = MUSCLE_COLOR[ex.muscle] ?? '#4a90e2';
            const prevW    = parseFloat(ex.prevWeight) || 0;
            const doneSets = ex.sets.filter(s => s.done);
            return (
              <View key={ex.uid} style={smS.exCard}>
                <View style={smS.exHeader}>
                  <View style={[smS.exDot, { backgroundColor: color }]} />
                  <Text style={smS.exName}>{ex.name}</Text>
                  <Text style={[smS.exMuscle, { color }]}>{ex.muscle}</Text>
                </View>
                {doneSets.length === 0 ? (
                  <Text style={smS.noSets}>No sets completed</Text>
                ) : (
                  doneSets.map((s, i) => {
                    const isPR   = prevW > 0 && setTop(ex, s) > prevW;
                    return (
                      <View key={s.id} style={smS.setLine}>
                        <Text style={smS.setLineNum}>{i + 1}</Text>
                        <Text style={[smS.setLineVal, isPR && smS.setLineValPR]}>
                          {ex.unilateral
                            ? formatSet(s.weight, s.reps, s.rWeight || s.weight, s.rReps || s.reps)
                            : formatSet(s.weight, s.reps)}
                        </Text>
                        {isPR && <Text style={smS.prTag}>PR</Text>}
                      </View>
                    );
                  })
                )}
              </View>
            );
          })}

          {/* ── Save as My Workout ──────────────────────────────────────── */}
          {!tplSaved ? (
            <Pressable
              style={({ pressed }) => [smS.tplBtn, pressed && { opacity: 0.80 }]}
              onPress={() => { setTplName(workoutName); setTplModalVisible(true); }}
            >
              <Ionicons name="bookmark-outline" size={18} color="#4a90e2" />
              <Text style={smS.tplBtnText}>Save as My Workout</Text>
            </Pressable>
          ) : (
            <View style={smS.tplSavedRow}>
              <Ionicons name="checkmark-circle" size={18} color="#3ecf8e" />
              <Text style={smS.tplSavedText}>Template saved!</Text>
            </View>
          )}

          {/* ── Done button ─────────────────────────────────────────────── */}
          <Pressable
            style={({ pressed }) => [smS.doneBtn, pressed && { opacity: 0.85 }]}
            onPress={onDone}
          >
            <LinearGradient
              colors={['rgba(62,207,142,0.90)', 'rgba(16,185,129,0.90)']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <Text style={smS.doneBtnText}>Done</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>

      {/* ── Save Template Modal ─────────────────────────────────────────── */}
      <Modal visible={tplModalVisible} transparent animationType="fade" onRequestClose={() => setTplModalVisible(false)}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={smS.tplOverlay}>
            <View style={smS.tplSheet}>
              <Text style={smS.tplSheetTitle}>Save as My Workout</Text>
              <Text style={smS.tplSheetLabel}>Workout name</Text>
              <TextInput
                style={smS.tplInput}
                value={tplName}
                onChangeText={setTplName}
                placeholder="e.g. Push Day A"
                placeholderTextColor="rgba(255,255,255,0.22)"
                autoCapitalize="words"
                autoFocus
                returnKeyType="done"
                onSubmitEditing={handleSaveTemplate}
              />
              <View style={smS.tplBtnRow}>
                <Pressable style={smS.tplCancel} onPress={() => setTplModalVisible(false)}>
                  <Text style={smS.tplCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[smS.tplSave, (!tplName.trim() || tplSaving) && { opacity: 0.5 }]}
                  onPress={handleSaveTemplate}
                  disabled={!tplName.trim() || tplSaving}
                >
                  <Text style={smS.tplSaveText}>{tplSaving ? 'Saving…' : 'Save'}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

const smS = StyleSheet.create({
  root:    { flex: 1 },
  safe:    { flex: 1 },
  scroll:  { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 50 },

  heroSection: { alignItems: 'center', paddingTop: 30, paddingBottom: 24, gap: 8 },
  heroEmoji:   { fontSize: 56 },
  heroTitle:   { fontSize: 22, fontWeight: '800', color: '#ffffff', textAlign: 'center' },
  heroMotiv:   { fontSize: 14, color: 'rgba(255,255,255,0.50)', textAlign: 'center', lineHeight: 20, maxWidth: 280 },

  statsCard: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.50)',
    borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    marginBottom: 16, overflow: 'hidden',
  },
  statGroup: { flex: 1, alignItems: 'center', paddingVertical: 14, position: 'relative' },
  statVal:   { fontSize: 16, fontWeight: '800', color: '#ffffff', marginBottom: 3 },
  statLabel: { fontSize: 10, color: 'rgba(255,255,255,0.50)', fontWeight: '600', letterSpacing: 0.5 },
  statDiv:   { position: 'absolute', right: 0, top: '15%', bottom: '15%', width: 1, backgroundColor: 'rgba(255,255,255,0.08)' },

  funCompare: { fontSize: 13, color: 'rgba(255,255,255,0.60)', textAlign: 'center', marginBottom: 10, fontStyle: 'italic' },

  restRow:  { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center', marginBottom: 24 },
  restText: { fontSize: 12, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },

  breakdownTitle: {
    fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)',
    letterSpacing: 1.5, marginBottom: 12,
  },
  exCard: {
    backgroundColor: 'rgba(0,0,0,0.40)',
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    padding: 14, marginBottom: 10,
  },
  exHeader:  { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  exDot:     { width: 8, height: 8, borderRadius: 4 },
  exName:    { flex: 1, fontSize: 14, fontWeight: '800', color: '#ffffff' },
  exMuscle:  { fontSize: 11, fontWeight: '700' },
  noSets:    { fontSize: 12, color: 'rgba(255,255,255,0.50)', fontStyle: 'italic' },
  setLine:   { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  setLineNum:   { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.50)', width: 16, textAlign: 'center' },
  setLineVal:   { flex: 1, fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.70)' },
  setLineValPR: { color: '#3ecf8e' },
  prTag: {
    fontSize: 10, fontWeight: '800', color: '#00c853',
    backgroundColor: 'rgba(0,200,83,0.14)',
    borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, letterSpacing: 0.5,
  },

  tplBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    marginTop: 20, paddingVertical: 15,
    backgroundColor: 'rgba(74,144,226,0.12)',
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(74,144,226,0.30)',
  },
  tplBtnText:   { fontSize: 15, fontWeight: '700', color: '#4a90e2' },
  tplSavedRow:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 20, paddingVertical: 14 },
  tplSavedText: { fontSize: 14, fontWeight: '700', color: '#3ecf8e' },

  doneBtn: {
    marginTop: 16, paddingVertical: 18,
    borderRadius: 18, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  doneBtnText: { fontSize: 17, fontWeight: '800', color: '#ffffff', letterSpacing: 0.3 },

  // Save template modal
  tplOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  tplSheet: {
    backgroundColor: '#0d1829',
    borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
    padding: 24, width: '100%',
  },
  tplSheetTitle: { fontSize: 18, fontWeight: '800', color: '#ffffff', marginBottom: 18 },
  tplSheetLabel: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.2, marginBottom: 8 },
  tplInput: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 14, paddingVertical: 13,
    fontSize: 15, color: '#ffffff', marginBottom: 20,
  },
  tplBtnRow:    { flexDirection: 'row', gap: 12 },
  tplCancel:    { flex: 1, paddingVertical: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center' },
  tplCancelText:{ fontSize: 15, fontWeight: '700', color: 'rgba(255,255,255,0.55)' },
  tplSave:      { flex: 2, paddingVertical: 14, borderRadius: 14, backgroundColor: '#4a90e2', alignItems: 'center' },
  tplSaveText:  { fontSize: 15, fontWeight: '800', color: '#ffffff' },
});

// ─── PR Toast ─────────────────────────────────────────────────────────────────

function PRToast({ name, diff }: { name: string; diff: string }) {
  const ty = useRef(new Animated.Value(-72)).current;
  const op = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(ty, { toValue: 0, damping: 18, stiffness: 220, useNativeDriver: true }),
      Animated.timing(op,  { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <Animated.View
      style={[prToastS.wrap, { transform: [{ translateY: ty }], opacity: op }]}
      pointerEvents="none"
    >
      <View style={prToastS.pill}>
        <Text style={prToastS.trophy}>🏆</Text>
        <View style={prToastS.textCol}>
          <Text style={prToastS.title} numberOfLines={1}>New PR — {name}</Text>
          <Text style={prToastS.sub}>+{diff} lbs above best</Text>
        </View>
      </View>
    </Animated.View>
  );
}

const prToastS = StyleSheet.create({
  wrap: {
    position: 'absolute', top: 0, left: 0, right: 0,
    alignItems: 'center', zIndex: 99, paddingTop: 12,
  },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: 'rgba(0,200,83,0.92)',
    borderRadius: 30, paddingHorizontal: 18, paddingVertical: 10,
    shadowColor: '#00c853', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.55, shadowRadius: 14,
  },
  trophy:  { fontSize: 22 },
  textCol: { gap: 1 },
  title:   { fontSize: 14, fontWeight: '800', color: '#ffffff' },
  sub:     { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },
});

// ─── Workout Screen ────────────────────────────────────────────────────────────

export default function WorkoutScreen() {
  const { userId } = useAuth();
  const uid = userId ?? '';

  const { favorites, toggle: toggleFavorite } = useFavorites();

  const {
    isActive, getElapsed, exercises,
    startWorkout, loadTemplate, endWorkout,
    workoutName, setWorkoutName, templateId,
    addExercise: ctxAddExercise, removeExercise,
    updateSet, deleteSet, completeSet, addSet, changeSetType, toggleUnilateral,
  } = useWorkout();

  const { templateId: paramTemplateId } = useLocalSearchParams<{ templateId?: string }>();

  const [pickerVisible,   setPickerVisible]   = useState(false);
  const [typeMenuTarget,  setTypeMenuTarget]  = useState<{ exerciseUid: string; setId: string } | null>(null);
  const [phase,           setPhase]           = useState<'active' | 'summary'>('active');
  const [summaryData,     setSummaryData]     = useState<SummaryData | null>(null);
  const [prToast,         setPrToast]         = useState<{ name: string; diff: string; key: number } | null>(null);
  const prTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const savingRef  = useRef(false);

  const handlePR = useCallback((name: string, diff: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    clearTimeout(prTimerRef.current);
    setPrToast({ name, diff, key: Date.now() });
    prTimerRef.current = setTimeout(() => setPrToast(null), 3200);
  }, []);

  // ── Link Up (live partner workout) ───────────────────────────────────────
  const linkUp = useActiveLinkUp();
  const lsid   = linkUp?.sessionId ?? null;

  // PRs in a Link Up = beating your own logged history, so load it
  const { data: progressData } = useProgress();
  useEffect(() => { if (lsid && uid) void refreshProgress(uid); }, [lsid, uid]);
  const prHistory = useMemo(() => bestByExercise(progressData?.workouts ?? []), [progressData?.workouts]);

  const [partnerToast, setPartnerToast] = useState<LinkUpEvent | null>(null);
  const [flareKey, setFlareKey] = useState(0);
  const onPartnerEvent = useCallback((e: LinkUpEvent) => {
    if (e.kind === 'set') return; // sets show quietly in the bar
    if (e.kind === 'pr' || e.kind === 'hype') setFlareKey(k => k + 1);
    Haptics.notificationAsync(
      e.kind === 'pr' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    );
    setPartnerToast(e);
  }, []);
  const live = useLinkUpLive(lsid, uid, onPartnerEvent);
  // Blue for you + one partner, green for three or more
  const theme = lsid ? groupTheme(Math.max(live.members.length, 2)) : null;

  // Keep my running totals in the session so partners see them
  useEffect(() => {
    if (!lsid || !uid) return;
    const t = setTimeout(() => { updateMyStats(lsid, uid, liveStats(exercises, prHistory)).catch(() => {}); }, 1200);
    return () => clearTimeout(t);
  }, [exercises, lsid, uid, prHistory]);

  const handleSetComplete = useCallback((ex: WorkoutExercise, setId: string) => {
    const set = ex.sets.find(s => s.id === setId);
    completeSet(ex.uid, setId);
    if (!lsid || !uid || !set || set.done) return;

    const w    = topWeight(set.weight, ex.unilateral ? (set.rWeight || set.weight) : undefined);
    const reps = set.reps || set.rReps || '0';
    postLinkUpEvent(lsid, uid, 'set', { exercise: ex.name, weight: w, reps }).catch(() => {});

    const before = Math.max(prHistory.get(ex.name.toLowerCase()) ?? 0, sessionBest(ex));
    const isPR   = (prHistory.get(ex.name.toLowerCase()) ?? 0) > 0 && w > before && (parseInt(reps) || 0) > 0;
    if (isPR) {
      setFlareKey(k => k + 1);
      handlePR(ex.name, String(Math.round((w - before) * 10) / 10));
      postLinkUpEvent(lsid, uid, 'pr', { exercise: ex.name, weight: w, reps }).catch(() => {});
    }
  }, [completeSet, lsid, uid, prHistory, handlePR]);

  // Ref to guard the startup effect running once
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current || isActive) return;
    startedRef.current = true;
    if (paramTemplateId) {
      fetchWorkoutTemplateById(paramTemplateId)
        .then(tpl => {
          if (!tpl) { startWorkout(); return; }
          loadTemplate(
            tpl.exercises.map(e => ({
              exId:       e.exercise_id,
              name:       e.name,
              muscle:     e.muscle,
              prevWeight: e.prev_weight ? String(e.prev_weight) : '',
              prevReps:   e.prev_reps   ? String(e.prev_reps)   : '',
              unilateral: e.unilateral,
            })),
            tpl.name,
            tpl.id,
          );
        })
        .catch(() => startWorkout());
    } else {
      startWorkout();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const addExercise = useCallback((ex: Exercise) => {
    ctxAddExercise({ id: ex.id, name: ex.name, muscle: ex.muscle });
    setPickerVisible(false);
  }, [ctxAddExercise]);

  const currentTypeMenuSet = useMemo(() => {
    if (!typeMenuTarget) return null;
    const ex = exercises.find(e => e.uid === typeMenuTarget.exerciseUid);
    return ex?.sets.find(s => s.id === typeMenuTarget.setId) ?? null;
  }, [typeMenuTarget, exercises]);

  const totalSets = exercises.reduce((a, ex) => a + ex.sets.filter(s => s.done).length, 0);
  const liveVolume = exercises.reduce((sum, ex) => sum + ex.sets.filter(s => s.done).reduce((v, set) =>
    v + setVolume(set.weight, set.reps, ex.unilateral ? set.rWeight : undefined, ex.unilateral ? set.rReps : undefined), 0), 0);

  // ── Finish workout ─────────────────────────────────────────────────────────
  const handleFinish = useCallback(() => {
    // Guests can try the full logger; saving it is what needs an account.
    // The workout stays on the device, so nothing is lost while they sign up.
    if (!uid && exercises.length > 0) { requireAccount(uid, 'workout'); return; }
    const completedCount = exercises.reduce((a, ex) => a + ex.sets.filter(s => s.done).length, 0);

    const doFinish = async () => {
      if (savingRef.current) return;
      savingRef.current = true;
      const seconds = getElapsed();
      const name = workoutName.trim() ||
        `Workout – ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

      const totalVolume = exercises.reduce((sum, ex) =>
        sum + ex.sets.filter(s => s.done).reduce((s2, set) =>
          s2 + setVolume(set.weight, set.reps, ex.unilateral ? set.rWeight : undefined, ex.unilateral ? set.rReps : undefined), 0), 0);

      const setsDetail = exercises
        .map(ex => {
          const prevW = parseFloat(ex.prevWeight) || 0;
          return {
            exercise_id: ex.exId,
            name:        ex.name,
            muscle:      ex.muscle,
            ...(ex.unilateral ? { unilateral: true } : {}),
            sets:        ex.sets
              .filter(s => s.done)
              .map(s => ({
                type:   s.type,
                weight: s.weight,
                reps:   s.reps,
                ...(ex.unilateral ? { r_weight: s.rWeight ?? '', r_reps: s.rReps ?? '' } : {}),
                is_pr:  prevW > 0 && setTop(ex, s) > prevW,
              })),
          };
        })
        .filter(ex => ex.sets.length > 0);

      if (!uid) {
        savingRef.current = false;
        requireAccount(uid, 'workout');
        return;
      }

      try {
        await insertWorkoutLog({
          user_id:      uid,
          workout_name: name,
          duration:     seconds,
          exercises:    exercises.length,
          total_volume: totalVolume,
          sets_detail:  setsDetail,
          ...(templateId ? { template_id: templateId } : {}),
        });

        if (templateId) {
          const updates = exercises
            .filter(ex => ex.sets.some(s => s.done))
            .map(ex => {
              const doneSets = ex.sets.filter(s => s.done);
              const best = doneSets.reduce((b, s) => setTop(ex, s) >= setTop(ex, b) ? s : b, doneSets[0]);
              return {
                exerciseId: ex.exId,
                prevWeight: best ? setTop(ex, best) : 0,
                prevReps:   parseInt(best?.reps ?? '')     || 0,
              };
            });
          // Progress hints are a bonus — never fail the save over them
          await updateTemplateProgress(templateId, updates).catch(() => {});
        }

        // Link Up: report in, claim bonus XP, and show the group summary instead
        if (lsid) {
          await finishLinkUp(lsid, uid, liveStats(exercises, prHistory)).catch(() => 0);
          setActiveLinkUp(null);
          endWorkout();
          router.replace({ pathname: '/partner/summary', params: { id: lsid } });
          return;
        }

        setSummaryData({ exercises: [...exercises], seconds, workoutName: name, totalVolume });
        setPhase('summary');
      } catch {
        // Keep the workout active (it's also saved on the device) so nothing is lost
        Alert.alert(
          "Couldn't save workout",
          'Check your connection and try again. Your workout is safe on this device until it saves.',
          [
            { text: 'Keep Editing', style: 'cancel' },
            { text: 'Try Again', onPress: () => { void doFinish(); } },
          ],
        );
      } finally {
        savingRef.current = false;
      }
    };

    Alert.alert(
      exercises.length === 0 ? 'End Workout?' : 'Finish Workout?',
      exercises.length === 0
        ? 'No exercises logged.'
        : `${exercises.length} exercise${exercises.length !== 1 ? 's' : ''}, ${completedCount} set${completedCount !== 1 ? 's' : ''} completed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: exercises.length === 0 ? 'Discard' : 'Save & Finish',
          onPress: exercises.length === 0
            ? () => { endWorkout(); router.back(); }
            : () => { void doFinish(); },
        },
      ],
    );
  }, [exercises, getElapsed, workoutName, templateId, endWorkout, uid, lsid, prHistory]);

  // ── Back button ────────────────────────────────────────────────────────────
  const handleBack = useCallback(() => {
    if (exercises.length === 0) { endWorkout(); router.back(); return; }
    Alert.alert(
      'Workout Still Active',
      'Your workout is still running. Do you want to go back without ending it?',
      [
        { text: 'Continue Workout', style: 'cancel' },
        { text: 'Go Back', onPress: () => router.back() },
      ],
    );
  }, [exercises, endWorkout]);

  // ── Summary screen ─────────────────────────────────────────────────────────
  if (phase === 'summary' && summaryData) {
    return (
      <WorkoutSummary
        data={summaryData}
        onDone={() => { endWorkout(); router.back(); }}
      />
    );
  }

  // ── Active workout screen ──────────────────────────────────────────────────
  return (
    <View style={ws.root}>
      <AppBackground />
      <KeyboardDoneBar />
      {prToast && <PRToast key={prToast.key} name={prToast.name} diff={prToast.diff} />}
      {partnerToast && (
        <PartnerToast key={partnerToast.id} event={partnerToast} card={live.cards.get(partnerToast.user_id)} />
      )}

      <ExercisePicker
        visible={pickerVisible}
        onAdd={addExercise}
        onClose={() => setPickerVisible(false)}
        favorites={favorites}
        onToggleFavorite={toggleFavorite}
      />

      <SetTypeMenu
        visible={typeMenuTarget !== null}
        current={currentTypeMenuSet?.type ?? 'WS'}
        onSelect={t => {
          if (typeMenuTarget) changeSetType(typeMenuTarget.exerciseUid, typeMenuTarget.setId, t);
          setTypeMenuTarget(null);
        }}
        onClose={() => setTypeMenuTarget(null)}
      />

      <SafeAreaView style={ws.safe}>
        {/* ── Header ─────────────────────────────────────────────────── */}
        <View style={ws.header}>
          <BackButton onPress={handleBack} />
          <View style={ws.headerCenter}>
            <View style={ws.activeDot} />
            <TextInput
              style={ws.headerTitle}
              value={workoutName}
              onChangeText={setWorkoutName}
              placeholder="New Workout"
              placeholderTextColor="rgba(255,255,255,0.35)"
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
            />
          </View>
          <WorkoutClock style={ws.timer} />
        </View>

        {/* ── Stats bar ─────────────────────────────────────────────── */}
        <View style={ws.statsRow}>
          {[
            { num: exercises.length,     label: 'Exercises' },
            { num: totalSets,            label: 'Sets done' },
            { num: fmtVolume(liveVolume), label: 'Volume'   },
          ].map((item, i, arr) => (
            <View key={item.label} style={ws.statGroup}>
              <Text style={ws.statNum} numberOfLines={1} adjustsFontSizeToFit>{item.num}</Text>
              <Text style={ws.statLabel}>{item.label}</Text>
              {i < arr.length - 1 && <View style={ws.statDiv} />}
            </View>
          ))}
        </View>

        {!!lsid && !!uid && (
          <LinkUpBar
            live={live}
            myId={uid}
            accent={theme?.color}
            onHype={() => { postLinkUpEvent(lsid, uid, 'hype').catch(() => {}); }}
          />
        )}

        <ScrollView
          style={ws.scroll}
          contentContainerStyle={ws.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {exercises.length === 0 ? (
            <View style={ws.emptyState}>
              <Ionicons name="barbell-outline" size={44} color="rgba(255,255,255,0.12)" />
              <Text style={ws.emptyTitle}>No exercises yet</Text>
              <Text style={ws.emptyHint}>Tap "Add Exercise" to start logging</Text>
            </View>
          ) : (
            exercises.map(ex => (
              <ExerciseBlock
                key={ex.uid}
                ex={ex}
                onSetUpdate={(setId, changes) => updateSet(ex.uid, setId, changes)}
                onSetDelete={setId => deleteSet(ex.uid, setId)}
                onSetComplete={setId => handleSetComplete(ex, setId)}
                onSetTypePress={setId => setTypeMenuTarget({ exerciseUid: ex.uid, setId })}
                onAddSet={() => addSet(ex.uid)}
                onRemoveExercise={() => removeExercise(ex.uid)}
                onToggleUnilateral={() => toggleUnilateral(ex.uid)}
                onPR={lsid ? undefined : handlePR}
                outline={theme?.color}
              />
            ))
          )}

          <Pressable
            style={({ pressed }) => [ws.addExBtn, pressed && { opacity: 0.8 }]}
            onPress={() => { Keyboard.dismiss(); setPickerVisible(true); }}
          >
            <View style={ws.addExIcon}>
              <Ionicons name="add" size={22} color="#ffffff" />
            </View>
            <Text style={ws.addExText}>Add Exercise</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [ws.finishBtn, pressed && { opacity: 0.80 }]}
            onPress={handleFinish}
          >
            <Ionicons name="checkmark-circle-outline" size={20} color={exercises.length > 0 ? '#3ecf8e' : '#ff6b6b'} />
            <Text style={[ws.finishText, { color: exercises.length > 0 ? '#3ecf8e' : '#ff6b6b' }]}>
              {exercises.length > 0 ? 'Save & Finish Workout' : 'End Workout'}
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>

      {theme && <EdgeGlow colors={theme.shades} flareKey={flareKey} />}
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const ws = StyleSheet.create({
  root:    { flex: 1 },
  safe:    { flex: 1 },
  scroll:  { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 130 },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10,
  },
  headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, marginHorizontal: 12 },
  activeDot:    { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3ecf8e', flexShrink: 0 },
  headerTitle: {
    flex: 1, fontSize: 16, fontWeight: '700', color: '#ffffff', padding: 0,
  },
  timer:        { fontSize: 18, fontWeight: '800', color: '#ffffff', letterSpacing: 0.5, minWidth: 52, textAlign: 'right' },

  statsRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 18, marginHorizontal: 16, marginBottom: 14, overflow: 'hidden',
  },
  statGroup:  { flex: 1, alignItems: 'center', paddingVertical: 13, position: 'relative' },
  statNum:    { fontSize: 20, fontWeight: '800', color: '#ffffff', marginBottom: 3, fontVariant: ['tabular-nums'] },
  statLabel:  { fontSize: 11, color: 'rgba(255,255,255,0.55)', fontWeight: '600', letterSpacing: 0.3 },
  statDiv: {
    position: 'absolute', right: 0, top: '20%', bottom: '20%',
    width: 1, backgroundColor: 'rgba(255,255,255,0.08)',
  },

  emptyState:  { alignItems: 'center', paddingTop: 60, paddingBottom: 20, gap: 10 },
  emptyTitle:  { fontSize: 17, fontWeight: '700', color: 'rgba(255,255,255,0.50)' },
  emptyHint:   { fontSize: 13, color: 'rgba(255,255,255,0.50)' },

  addExBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: 'rgba(74,144,226,0.14)',
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(74,144,226,0.35)',
    paddingVertical: 16, paddingHorizontal: 20,
    marginBottom: 12,
  },
  addExIcon: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: '#4a90e2',
    alignItems: 'center', justifyContent: 'center',
  },
  addExText:  { fontSize: 15, fontWeight: '700', color: '#4a90e2' },

  finishBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    borderRadius: 16, paddingVertical: 16,
    backgroundColor: 'rgba(0,0,0,0.40)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
  },
  finishText: { fontSize: 16, fontWeight: '700', letterSpacing: 0.3 },
});
