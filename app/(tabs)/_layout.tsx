import { DONE_BAR_ID, KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Tabs, router } from 'expo-router';
import { SaveToast, ToastStatus } from '@/components/SaveToast';
import {
  LogExerciseDetail,
  WorkoutTemplateWithExercises,
  fetchLastWorkoutLogByName,
  fetchProfile,
  fetchRecentWorkoutLogs,
  fetchWorkoutTemplates,
  insertCustomExercise,
  insertRecoveryLog,
  logWeight,
  upsertProfile,
} from '@/lib/database';
import {
  QUICK_START_TEMPLATES,
  type QuickStartTemplate,
} from '@/lib/quickStartTemplates';
import { useAuth } from '@/lib/authContext';
import { requireAccount } from '@/lib/accountGate';
import { emitUIEvent } from '@/lib/uiEvents';
import { LINKUP_COLOR, LINKUP_NAME } from '@/constants/social';
import { MUSCLE_COLOR, MUSCLE_GROUPS, type MuscleGroup } from '@/constants/exercises';
import { useWorkout } from '@/lib/workoutContext';
import { refreshProgress, useProgress } from '@/lib/progressData';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';

const EQUIPMENT_TYPES = [
  'Barbell', 'Dumbbell', 'Cable', 'Machine',
  'Bodyweight', 'Kettlebell', 'Resistance Band', 'Other',
] as const;
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];
type SheetType = 'checkin' | 'workout' | 'weight' | 'home' | null;

// ─── Slider Row ────────────────────────────────────────────────────────────────

function SliderRow({
  label, value, min, max, onChange, color, unit,
}: {
  label: string; value: number; min: number; max: number;
  onChange: (v: number) => void; color: string; unit?: string;
}) {
  const [trackWidth, setTrackWidth] = useState(200);
  const pct = Math.max(0, Math.min(1, (value - min) / (max - min)));

  return (
    <View style={slS.row}>
      <View style={slS.labelRow}>
        <Text style={slS.label}>{label}</Text>
        <Text style={[slS.val, { color }]}>{value}{unit ?? ''}</Text>
      </View>
      <View
        onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          const x = Math.max(0, Math.min(e.nativeEvent.locationX, trackWidth));
          onChange(Math.round(min + (x / trackWidth) * (max - min)));
        }}
        onResponderMove={(e) => {
          const x = Math.max(0, Math.min(e.nativeEvent.locationX, trackWidth));
          onChange(Math.round(min + (x / trackWidth) * (max - min)));
        }}
        style={slS.track}
      >
        <View style={[slS.fill, { width: `${pct * 100}%` as any, backgroundColor: color }]} />
        <View style={[
          slS.thumb,
          { left: `${pct * 100}%` as any, backgroundColor: color, transform: [{ translateX: -9 }] },
        ]} />
      </View>
    </View>
  );
}

const slS = StyleSheet.create({
  row:      { marginBottom: 24 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 },
  label:    { fontSize: 14, color: 'rgba(255,255,255,0.65)', fontWeight: '600' },
  val:      { fontSize: 17, fontWeight: '800' },
  track: {
    height: 5, backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 3, justifyContent: 'center',
  },
  fill:  { position: 'absolute', left: 0, top: 0, height: 5, borderRadius: 3 },
  thumb: {
    position: 'absolute', width: 18, height: 18, borderRadius: 9, top: -6.5,
    shadowColor: '#fff', shadowOpacity: 0.3, shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 }, elevation: 3,
  },
});

// ─── Bottom Sheet ──────────────────────────────────────────────────────────────

function BottomSheet({
  visible, onClose, title, children,
}: {
  visible: boolean; onClose: () => void; title: string; children: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  const ty = useSharedValue(500);
  const op = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
    }
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      ty.value = withSpring(0, { damping: 22, stiffness: 200 });
      op.value = withTiming(1, { duration: 220 });
    } else {
      ty.value = withTiming(500, { duration: 280, easing: Easing.in(Easing.cubic) });
      op.value = withTiming(0, { duration: 260 });
      // Use setTimeout to unmount after animation — avoids calling setState from UI thread
      const t = setTimeout(() => setMounted(false), 300);
      return () => clearTimeout(t);
    }
  }, [visible, mounted]);

  const sheetStyle    = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: op.value }));

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <KeyboardDoneBar />
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[bsS.backdrop, backdropStyle]} />
        </TouchableWithoutFeedback>
        <Animated.View style={[bsS.sheet, sheetStyle]}>
          <View style={bsS.handle} />
          <View style={bsS.header}>
            <Text style={bsS.title}>{title}</Text>
            <Pressable onPress={onClose} style={bsS.closeBtn}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.45)" />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const bsS = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(4,8,20,0.97)',
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 20, paddingBottom: 48,
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.7, shadowRadius: 28, elevation: 20,
  },
  handle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignSelf: 'center', marginTop: 12, marginBottom: 4,
  },
  header: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.07)',
    marginBottom: 8,
  },
  title:    { fontSize: 18, fontWeight: '800', color: '#ffffff' },
  closeBtn: { padding: 6, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)' },
});

// ─── Sheet Styles ──────────────────────────────────────────────────────────────

const shS = StyleSheet.create({
  body:       { paddingTop: 12, paddingBottom: 8 },
  saveBtn: {
    borderRadius: 14, paddingVertical: 15, alignItems: 'center',
    borderWidth: 1, marginTop: 8,
  },
  saveBtnText: { fontSize: 16, fontWeight: '700', letterSpacing: 0.3 },
  // Check-in
  ciSaveBtn:  { backgroundColor: 'rgba(74,144,226,0.85)', borderColor: 'rgba(74,144,226,0.5)' },
  // Train
  nameInput: {
    fontSize: 20, fontWeight: '700', color: '#ffffff', padding: 0,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 12, marginBottom: 24,
  },
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    borderRadius: 16, paddingVertical: 18, paddingHorizontal: 20,
    marginBottom: 12, borderWidth: 1,
  },
  actionBtnPrimary:   { backgroundColor: 'rgba(74,144,226,0.18)',  borderColor: 'rgba(74,144,226,0.40)'  },
  actionBtnSecondary: { backgroundColor: 'rgba(0,0,0,0.40)', borderColor: 'rgba(255,255,255,0.12)' },
  actionIconBox: {
    width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
  },
  actionTitle: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  actionSub:   { fontSize: 12, color: 'rgba(255,255,255,0.60)', marginTop: 2 },
  // Food
  searchRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12, gap: 10,
  },
  searchInput:  { flex: 1, fontSize: 15, color: '#ffffff', padding: 0 },
  cameraBtn:    { padding: 6, borderRadius: 10, backgroundColor: 'rgba(255,149,0,0.14)' },
  manualRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 16, paddingHorizontal: 16,
    backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
  },
  manualText: { fontSize: 15, fontWeight: '600', color: 'rgba(255,255,255,0.72)' },
  // Weight
  weightInputRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, justifyContent: 'center', marginTop: 16, marginBottom: 6 },
  weightInput:    { fontSize: 80, fontWeight: '900', color: '#ffffff', padding: 0, minWidth: 140, textAlign: 'center' },
  weightUnit:     { fontSize: 22, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
  weightHint:     { fontSize: 13, color: 'rgba(255,255,255,0.50)', textAlign: 'center', marginBottom: 28 },
  wtSaveBtn:      { backgroundColor: 'rgba(62,207,142,0.85)', borderColor: 'rgba(62,207,142,0.5)' },

  // Workout sheet — active pip
  activePip: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: '#3ecf8e',
    shadowColor: '#3ecf8e', shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8, shadowRadius: 4,
  },

  // Create Exercise form
  ceSaveBtn:    { backgroundColor: 'rgba(167,139,250,0.85)', borderColor: 'rgba(167,139,250,0.5)' },
  backRow:      { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 18 },
  backText:     { fontSize: 14, color: 'rgba(255,255,255,0.60)', fontWeight: '600' },
  formLabel:    { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.60)', letterSpacing: 1, marginBottom: 8 },
  formLabelOpt: { fontWeight: '500', fontSize: 11, color: 'rgba(255,255,255,0.50)' },
  formInput: {
    backgroundColor: 'rgba(0,0,0,0.40)',
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, color: '#ffffff', marginBottom: 18,
  },
  formInputMulti: { minHeight: 68, textAlignVertical: 'top' },
  formError:    { fontSize: 13, color: '#ff6b6b', marginBottom: 12, marginTop: -8 },
  chipScroll:   { marginBottom: 18 },
  chipRow:      { gap: 8, paddingRight: 4 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 20, borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '700' },
});

// ─── Check-In Sheet ────────────────────────────────────────────────────────────

function CheckInSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { userId } = useAuth();
  const [sleep,      setSleep]      = useState(7);
  const [energy,     setEnergy]     = useState(7);
  const [soreness,   setSoreness]   = useState(3);
  const [mood,       setMood]       = useState(7);
  const [saveStatus, setSaveStatus] = useState<ToastStatus>(null);

  const handleSave = async () => {
    if (!userId) { onClose(); requireAccount(userId, 'checkin', { afterModal: true }); return; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Wellness score: avg of sleep (normalised to 10), energy, inverted soreness, mood
    const score = Math.round(
      ((sleep / 1.2) + energy + (10 - soreness) + mood) / 4 * 10,
    ) / 10;

    setSaveStatus('saving');
    try {
      await insertRecoveryLog({
        user_id:      userId,
        sleep_hours:  sleep,
        energy_level: energy,
        soreness,
        mood,
        score,
      });
      void refreshProgress(userId);
      setSaveStatus('saved');
      setTimeout(() => { setSaveStatus(null); onClose(); }, 1400);
    } catch {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus(null), 2400);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Daily Check-in">
      <View style={shS.body}>
        <SliderRow label="Sleep Hours"  value={sleep}    min={0} max={12} onChange={setSleep}    color="#4a90e2" unit="h" />
        <SliderRow label="Energy Level" value={energy}   min={1} max={10} onChange={setEnergy}   color="#3ecf8e" />
        <SliderRow label="Soreness"     value={soreness} min={1} max={10} onChange={setSoreness} color="#ff9500" />
        <SliderRow label="Mood"         value={mood}     min={1} max={10} onChange={setMood}     color="#c084fc" />
        <SaveToast status={saveStatus} />
        <Pressable
          style={({ pressed }) => [shS.saveBtn, shS.ciSaveBtn, pressed && { opacity: 0.8 }]}
          onPress={handleSave}
        >
          <Text style={[shS.saveBtnText, { color: '#ffffff' }]}>
            {saveStatus === 'saving' ? 'Saving…' : 'Save Check-in'}
          </Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

// ─── Workout Sheet ─────────────────────────────────────────────────────────────

function WorkoutSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { isActive, startWorkout, confirmStartNew } = useWorkout();

  // Which "page" of the sheet is shown
  const [view, setView] = useState<'menu' | 'create'>('menu');

  // Create-exercise form state
  const [exName,     setExName]     = useState('');
  const [muscle,     setMuscle]     = useState<MuscleGroup | ''>('');
  const [equipment,  setEquipment]  = useState('');
  const [notes,      setNotes]      = useState('');
  const [saving,     setSaving]     = useState(false);
  const [formError,  setFormError]  = useState('');

  const resetForm = () => {
    setExName(''); setMuscle(''); setEquipment(''); setNotes(''); setFormError('');
  };

  const handleClose = () => { setView('menu'); resetForm(); onClose(); };

  const { userId } = useAuth();

  const handleSaveExercise = async () => {
    if (!exName.trim())  { setFormError('Exercise name is required.'); return; }
    if (!muscle)         { setFormError('Select a muscle group.');      return; }
    if (!equipment)      { setFormError('Select an equipment type.');   return; }
    if (!userId)         { setFormError('Not signed in.');              return; }
    setFormError('');
    setSaving(true);
    try {
      await insertCustomExercise({
        user_id:              userId,
        name:                 exName.trim(),
        primary_muscle_group: muscle,
        equipment_type:       equipment,
        notes:                notes.trim(),
      });
      resetForm();
      setView('menu');
      onClose();
    } catch (e: unknown) {
      setFormError((e as Error)?.message ?? 'Failed to save.');
    } finally {
      setSaving(false);
    }
  };

  const title = view === 'create' ? 'Create Exercise' : 'Train';

  return (
    <BottomSheet visible={visible} onClose={handleClose} title={title}>
      {view === 'menu' ? (
        <View style={shS.body}>
          {/* Start New Workout */}
          <Pressable
            style={({ pressed }) => [shS.actionBtn, shS.actionBtnPrimary, pressed && { opacity: 0.75 }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              confirmStartNew(() => {
                startWorkout();
                onClose();
                router.push('/workout');
              }, onClose);
            }}
          >
            <View style={[shS.actionIconBox, { backgroundColor: 'rgba(74,144,226,0.25)' }]}>
              <Ionicons name="play-circle-outline" size={22} color="#4a90e2" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={shS.actionTitle}>Start New Workout</Text>
              <Text style={shS.actionSub}>Begin a full training session</Text>
            </View>
          </Pressable>

          {/* Resume / Add Exercise (only when a workout is already active) */}
          {isActive && (
            <Pressable
              style={({ pressed }) => [shS.actionBtn, shS.actionBtnSecondary, pressed && { opacity: 0.75 }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onClose();
                router.push('/workout');
              }}
            >
              <View style={[shS.actionIconBox, { backgroundColor: 'rgba(62,207,142,0.14)' }]}>
                <Ionicons name="barbell-outline" size={22} color="#3ecf8e" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={shS.actionTitle}>Resume Workout</Text>
                <Text style={shS.actionSub}>Continue your active session</Text>
              </View>
              <View style={shS.activePip} />
            </Pressable>
          )}

          {/* Create Custom Exercise */}
          <Pressable
            style={({ pressed }) => [shS.actionBtn, shS.actionBtnSecondary, pressed && { opacity: 0.75 }]}
            onPress={() => {
              if (!userId) { onClose(); requireAccount(userId, 'exercise', { afterModal: true }); return; }
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setView('create');
            }}
          >
            <View style={[shS.actionIconBox, { backgroundColor: 'rgba(167,139,250,0.14)' }]}>
              <Ionicons name="add-circle-outline" size={22} color="#a78bfa" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={shS.actionTitle}>Create Custom Exercise</Text>
              <Text style={shS.actionSub}>Add it to your personal library</Text>
            </View>
          </Pressable>
        </View>
      ) : (
        /* ── Create Exercise form ─────────────────────────────────────── */
        <View style={shS.body}>
          {/* Back link */}
          <Pressable
            style={shS.backRow}
            onPress={() => { resetForm(); setView('menu'); }}
          >
            <Ionicons name="chevron-back" size={16} color="rgba(255,255,255,0.45)" />
            <Text style={shS.backText}>Back</Text>
          </Pressable>

          {/* Name */}
          <Text style={shS.formLabel}>Exercise Name</Text>
          <TextInput
            style={shS.formInput}
            value={exName}
            onChangeText={setExName}
            placeholder="e.g. Cable Fly"
            placeholderTextColor="rgba(255,255,255,0.22)"
            selectionColor="#a78bfa"
            returnKeyType="done"
          />

          {/* Muscle Group */}
          <Text style={shS.formLabel}>Muscle Group</Text>
          <ScrollView
            horizontal showsHorizontalScrollIndicator={false}
            style={shS.chipScroll} contentContainerStyle={shS.chipRow}
          >
            {MUSCLE_GROUPS.filter(mg => mg !== 'All').map(mg => {
              const active = muscle === mg;
              const color  = MUSCLE_COLOR[mg];
              return (
                <Pressable
                  key={mg}
                  onPress={() => setMuscle(mg)}
                  style={[
                    shS.chip,
                    active
                      ? { backgroundColor: color + '28', borderColor: color + '80' }
                      : { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.12)' },
                  ]}
                >
                  <Text style={[shS.chipText, { color: active ? color : 'rgba(255,255,255,0.45)' }]}>
                    {mg}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Equipment */}
          <Text style={shS.formLabel}>Equipment</Text>
          <ScrollView
            horizontal showsHorizontalScrollIndicator={false}
            style={shS.chipScroll} contentContainerStyle={shS.chipRow}
          >
            {EQUIPMENT_TYPES.map(eq => {
              const active = equipment === eq;
              return (
                <Pressable
                  key={eq}
                  onPress={() => setEquipment(eq)}
                  style={[
                    shS.chip,
                    active
                      ? { backgroundColor: 'rgba(167,139,250,0.25)', borderColor: 'rgba(167,139,250,0.70)' }
                      : { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.12)' },
                  ]}
                >
                  <Text style={[shS.chipText, { color: active ? '#a78bfa' : 'rgba(255,255,255,0.45)' }]}>
                    {eq}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Notes */}
          <Text style={shS.formLabel}>
            Notes <Text style={shS.formLabelOpt}>(optional)</Text>
          </Text>
          <TextInput
            style={[shS.formInput, shS.formInputMulti]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Cues, tips..."
            placeholderTextColor="rgba(255,255,255,0.22)"
            selectionColor="#a78bfa"
            multiline
            numberOfLines={3}
          />

          {formError ? <Text style={shS.formError}>{formError}</Text> : null}

          <Pressable
            style={({ pressed }) => [shS.saveBtn, shS.ceSaveBtn, pressed && { opacity: 0.82 }, saving && { opacity: 0.6 }]}
            onPress={handleSaveExercise}
            disabled={saving}
          >
            {saving
              ? <ActivityIndicator size="small" color="#fff" />
              : <Text style={[shS.saveBtnText, { color: '#ffffff' }]}>Save Exercise</Text>
            }
          </Pressable>
        </View>
      )}
    </BottomSheet>
  );
}

// ─── Home Action Sheet ─────────────────────────────────────────────────────────

function HomeActionSheet({
  visible,
  onClose,
  onQuickLog,
}: {
  visible:    boolean;
  onClose:    () => void;
  onQuickLog: (type: 'food' | 'checkin' | 'weight') => void;
}) {
  const { userId, session } = useAuth();
  const { loadTemplate, confirmStartNew } = useWorkout();
  const uid = userId ?? '';

  const [greeting,       setGreeting]       = useState('');
  const [savedTemplates, setSavedTemplates] = useState<WorkoutTemplateWithExercises[]>([]);

  useEffect(() => {
    if (!visible || !uid) return;
    (async () => {
      try {
        const [profile, templates, recentLogs] = await Promise.all([
          fetchProfile(uid),
          fetchWorkoutTemplates(uid),
          fetchRecentWorkoutLogs(uid, 1),
        ]);

        setSavedTemplates(templates.slice(0, 4));

        const rawName    = profile?.username ?? session?.user?.email?.split('@')[0] ?? '';
        const nameSuffix = rawName ? `, ${rawName}` : '';
        const hour       = new Date().getHours();
        const timeWord   = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
        const lastLog    = recentLogs[0];

        if (lastLog?.logged_at) {
          const diffDays = Math.floor(
            (Date.now() - new Date(lastLog.logged_at).getTime()) / 86400000,
          );
          if (diffDays === 0) {
            setGreeting(`You already trained today${nameSuffix}. Nice work.`);
          } else if (diffDays === 1) {
            setGreeting(`Rest day or back at it? Your call${nameSuffix}.`);
          } else if (diffDays >= 3) {
            setGreeting(
              `It's been ${diffDays} days${nameSuffix}. Your ${QUICK_START_TEMPLATES[0].name} kit is ready.`,
            );
          } else {
            setGreeting(`Good ${timeWord}${nameSuffix}. Ready to train?`);
          }
        } else {
          setGreeting(`Good ${timeWord}${nameSuffix}. Ready to train?`);
        }
      } catch { /* ignore — greeting and templates are optional */ }
    })();
  }, [visible, uid]);

  const startKit = (tpl: QuickStartTemplate) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    confirmStartNew(() => { void launchKit(tpl); }, onClose);
  };

  const launchKit = async (tpl: QuickStartTemplate) => {
    type GhostEntry = { weight: string; reps: string; unilateral?: boolean };
    const ghostMap: Record<string, GhostEntry> = {};
    try {
      const prev = await fetchLastWorkoutLogByName(uid, tpl.name);
      if (prev?.sets_detail) {
        for (const ex of prev.sets_detail as LogExerciseDetail[]) {
          const best = (ex.sets as Array<{ weight: string; reps: string }>).reduce<GhostEntry | null>(
            (b, s) => (!s.weight ? b : !b ? s : parseFloat(s.weight) >= parseFloat(b.weight) ? s : b),
            null,
          );
          if (best) ghostMap[ex.name.toLowerCase()] = { ...best, unilateral: ex.unilateral };
        }
      }
    } catch { /* ghost numbers are optional */ }

    loadTemplate(
      tpl.exercises.map(ex => {
        const ghost = ghostMap[ex.name.toLowerCase()];
        return {
          exId: ex.exId, name: ex.name, muscle: ex.muscle,
          prevWeight: ghost?.weight ?? '', prevReps: ghost?.reps ?? '', setCount: ex.sets,
          unilateral: ghost?.unilateral,
        };
      }),
      tpl.name, null,
    );
    onClose();
    router.push('/workout');
  };

  const startSavedTemplate = (tpl: WorkoutTemplateWithExercises) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    confirmStartNew(() => launchSavedTemplate(tpl), onClose);
  };

  const launchSavedTemplate = (tpl: WorkoutTemplateWithExercises) => {
    loadTemplate(
      tpl.exercises.map(ex => ({
        exId:       ex.exercise_id,
        name:       ex.name,
        muscle:     ex.muscle,
        prevWeight: String(ex.prev_weight ?? ''),
        prevReps:   String(ex.prev_reps   ?? ''),
        unilateral: ex.unilateral,
        setCount:   1,
      })),
      tpl.name,
      tpl.id,
    );
    onClose();
    router.push('/workout');
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="What are you working on today?">
      <View style={haS.body}>
        {!!greeting && <Text style={haS.greeting}>{greeting}</Text>}

        <Pressable
          style={({ pressed }) => [haS.linkUpRow, pressed && { opacity: 0.75 }]}
          onPress={() => {
            onClose();
            if (!requireAccount(userId, 'social', { afterModal: true })) return;
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setTimeout(() => router.push('/partner'), 250);
          }}
        >
          <View style={[haS.iconBox, { backgroundColor: LINKUP_COLOR + '2a' }]}>
            <Ionicons name="people" size={18} color={LINKUP_COLOR} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={haS.rowTitle}>{LINKUP_NAME} with a partner</Text>
            <Text style={haS.rowSub}>Train together live · bonus XP</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={LINKUP_COLOR} />
        </Pressable>

        {savedTemplates.length > 0 && (
          <>
            <Text style={haS.sectionLabel}>YOUR WORKOUTS</Text>
            {savedTemplates.map(tpl => (
              <Pressable
                key={tpl.id}
                style={({ pressed }) => [haS.row, pressed && { opacity: 0.70 }]}
                onPress={() => startSavedTemplate(tpl)}
              >
                <View style={[haS.iconBox, { backgroundColor: 'rgba(74,144,226,0.18)' }]}>
                  <Ionicons name="barbell-outline" size={18} color="#4a90e2" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={haS.rowTitle}>{tpl.name}</Text>
                  <Text style={haS.rowSub}>{tpl.exercises.length} exercises</Text>
                </View>
                <Ionicons name="play-circle" size={28} color="#4a90e2" />
              </Pressable>
            ))}
          </>
        )}

        <Text style={[haS.sectionLabel, savedTemplates.length > 0 && { marginTop: 18 }]}>
          FREE KITS
        </Text>
        {QUICK_START_TEMPLATES.map(tpl => (
          <Pressable
            key={tpl.id}
            style={({ pressed }) => [haS.row, pressed && { opacity: 0.70 }]}
            onPress={() => startKit(tpl)}
          >
            <View style={[haS.iconBox, { backgroundColor: tpl.color + '22' }]}>
              <Ionicons name={tpl.icon as any} size={18} color={tpl.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={haS.rowTitle}>{tpl.name}</Text>
              <Text style={haS.rowSub}>{tpl.exercises.length} exercises · {tpl.duration}</Text>
            </View>
            <Ionicons name="play-circle" size={28} color={tpl.color} />
          </Pressable>
        ))}

        <View style={haS.divider} />

        <Text style={haS.sectionLabel}>QUICK LOG</Text>
        {([
          { label: 'Log Food',       icon: 'nutrition-outline', color: '#ff9500', type: 'food'    },
          { label: 'Daily Check-in', icon: 'pulse-outline',     color: '#4a90e2', type: 'checkin' },
          { label: 'Log Weight',     icon: 'scale-outline',     color: '#3ecf8e', type: 'weight'  },
        ] as const).map(item => (
          <Pressable
            key={item.label}
            style={({ pressed }) => [haS.logRow, pressed && { opacity: 0.70 }]}
            onPress={() => onQuickLog(item.type)}
          >
            <View style={[haS.iconBox, { backgroundColor: item.color + '22' }]}>
              <Ionicons name={item.icon as any} size={18} color={item.color} />
            </View>
            <Text style={haS.logLabel}>{item.label}</Text>
            <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.22)" />
          </Pressable>
        ))}
      </View>
    </BottomSheet>
  );
}

const haS = StyleSheet.create({
  linkUpRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    padding: 12, borderRadius: 16, marginBottom: 20,
    backgroundColor: 'rgba(255,79,139,0.10)', borderWidth: 1, borderColor: 'rgba(255,79,139,0.35)',
  },
  body:         { paddingTop: 4, paddingBottom: 8 },
  greeting: {
    fontSize: 14, fontStyle: 'italic',
    color: 'rgba(255,255,255,0.60)',
    marginBottom: 20, lineHeight: 20,
  },
  sectionLabel: {
    fontSize: 10, fontWeight: '700',
    color: 'rgba(255,255,255,0.50)',
    letterSpacing: 1.4, marginBottom: 10,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 12, paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  iconBox: {
    width: 40, height: 40, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  rowTitle: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  rowSub:   { fontSize: 12, color: 'rgba(255,255,255,0.60)', marginTop: 2 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginVertical: 20,
  },
  logRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 14, paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  logLabel: {
    flex: 1, fontSize: 15, fontWeight: '600',
    color: 'rgba(255,255,255,0.80)',
  },
});

// ─── Weight Sheet ──────────────────────────────────────────────────────────────

function WeightSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { userId } = useAuth();
  const { data: progressData } = useProgress();
  const [weight,     setWeight]     = useState('');
  const [saveStatus, setSaveStatus] = useState<ToastStatus>(null);

  // Start from the last saved weight each time the sheet opens
  const lastWeight = progressData?.profile?.current_weight;
  useEffect(() => {
    if (visible) setWeight(lastWeight ? String(lastWeight) : '');
  }, [visible, lastWeight]);

  const handleSave = async () => {
    const lbs = parseFloat(weight);
    if (!userId) { onClose(); requireAccount(userId, 'weight', { afterModal: true }); return; }
    if (isNaN(lbs) || lbs <= 0) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    setSaveStatus('saving');
    try {
      await logWeight(userId, lbs);
      void refreshProgress(userId);
      setSaveStatus('saved');
      setTimeout(() => { setSaveStatus(null); onClose(); }, 1400);
    } catch {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus(null), 2400);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Log Weight">
      <View style={[shS.body, { alignItems: 'stretch' }]}>
        <View style={shS.weightInputRow}>
          <TextInput
            style={shS.weightInput}
            value={weight}
            onChangeText={setWeight}
            placeholder="0"
            placeholderTextColor="rgba(255,255,255,0.25)"
            keyboardType="decimal-pad"
            inputAccessoryViewID={DONE_BAR_ID}
            selectionColor="#3ecf8e"
          />
          <Text style={shS.weightUnit}>lbs</Text>
        </View>
        <Text style={shS.weightHint}>Enter your current body weight</Text>
        <SaveToast status={saveStatus} />
        <Pressable
          style={({ pressed }) => [shS.saveBtn, shS.wtSaveBtn, pressed && { opacity: 0.8 }]}
          onPress={handleSave}
        >
          <Text style={[shS.saveBtnText, { color: '#ffffff' }]}>
            {saveStatus === 'saving' ? 'Saving…' : 'Save Weight'}
          </Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

// ─── Tab Config ────────────────────────────────────────────────────────────────

const TAB_CONFIG: Record<string, {
  focused: IoniconName; unfocused: IoniconName; label: string; color: string;
}> = {
  index:    { focused: 'home',        unfocused: 'home-outline',        label: 'Home',     color: '#4a90e2' },
  train:    { focused: 'barbell',     unfocused: 'barbell-outline',     label: 'Train',    color: '#ef4444' },
  food:     { focused: 'nutrition',   unfocused: 'nutrition-outline',   label: 'Food',     color: '#ff9500' },
  progress: { focused: 'stats-chart', unfocused: 'stats-chart-outline', label: 'Progress', color: '#c084fc' },
};

const FAB_COLOR = '#4a90e2';

// ─── Tab Button ────────────────────────────────────────────────────────────────

function TabBtn({
  route, isActive, onPress,
}: {
  route: { name: string; key: string };
  isActive: boolean;
  onPress: () => void;
}) {
  const cfg = TAB_CONFIG[route.name];
  if (!cfg) return null;
  const tint = isActive ? cfg.color : 'rgba(255,255,255,0.60)';
  return (
    <Pressable
      style={({ pressed }) => [tbS.tab, pressed && { opacity: 0.7 }]}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
    >
      <View style={tbS.iconWrap}>
        <Ionicons name={isActive ? cfg.focused : cfg.unfocused} size={22} color={tint} />
      </View>
      <Text style={[tbS.label, { color: tint }]}>{cfg.label}</Text>
    </Pressable>
  );
}

// ─── Custom Tab Bar ────────────────────────────────────────────────────────────

function CustomTabBar({ state, emitter, navigateToTab }: any) {
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState<SheetType>(null);
  const fabScale = useSharedValue(1);
  const bloomOp  = useSharedValue(0.20);


  const activeRoute = state.routes[state.index]?.name ?? 'index';

  // Slow breathing glow — pulses 20%→40% opacity over 3 s
  useEffect(() => {
    bloomOp.value = withRepeat(
      withTiming(0.40, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
  }, []);

  const openSheet = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    fabScale.value = withSequence(
      withTiming(0.86, { duration: 90 }),
      withSpring(1, { damping: 12, stiffness: 220 }),
    );
    if (activeRoute === 'train')         setSheet('workout');
    else if (activeRoute === 'food')     emitUIEvent('food:search');
    else if (activeRoute === 'progress') setSheet('weight');
    else                                 setSheet('home');
  }, [activeRoute]);

  const fabStyle   = useAnimatedStyle(() => ({
    transform: [{ scale: fabScale.value }],
  }));
  const bloomStyle = useAnimatedStyle(() => ({
    opacity: bloomOp.value,
  }));

  const visibleRoutes = state.routes;

  // Switch tabs the way the built-in tab bar does: announce the press (so screens can
  // react, e.g. scroll to top), then use the navigator's own navigateToTab.
  const goToTab = (route: { key: string }, isActive: boolean) => {
    const event = emitter?.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (isActive || event?.defaultPrevented) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigateToTab(route.key);
  };
  const left  = visibleRoutes.slice(0, 2);
  const right = visibleRoutes.slice(2, 4);

  // Float above the home indicator with a fixed gap
  const bottomOffset = Math.max(insets.bottom, 12) + 8;

  return (
    <>
      <HomeActionSheet
        visible={sheet === 'home'}
        onClose={() => setSheet(null)}
        onQuickLog={(type) => {
          if (type !== 'food') { setSheet(type); return; }
          // Food logging lives on the Food tab: go there and open its search
          setSheet(null);
          const food = state.routes.find((r: { name: string }) => r.name === 'food');
          if (food) navigateToTab(food.key);
          setTimeout(() => emitUIEvent('food:search'), 400);
        }}
      />
      <CheckInSheet visible={sheet === 'checkin'} onClose={() => setSheet(null)} />
      <WorkoutSheet visible={sheet === 'workout'} onClose={() => setSheet(null)} />
      <WeightSheet  visible={sheet === 'weight'}  onClose={() => setSheet(null)} />

      <View style={[tbS.container, { bottom: bottomOffset }]}>

        {/* ── FAB — floats above the frosted pill ───────────────────────── */}
        <View style={tbS.fabOuter}>
          {/* Reactor bloom disc — animated breathing glow */}
          <Animated.View style={[tbS.fabBloom, bloomStyle]} pointerEvents="none" />
          <Animated.View style={[tbS.fabGlow, fabStyle]}>
            <Pressable
              style={({ pressed }) => [tbS.fab, pressed && { opacity: 0.85 }]}
              onPress={openSheet}
              accessibilityRole="button"
              accessibilityLabel="Quick Add"
            >
              <Ionicons name="add" size={30} color="#ffffff" />
            </Pressable>
          </Animated.View>
        </View>

        {/* ── Frosted glass pill ─────────────────────────────────────────── */}
        <BlurView style={tbS.pill} intensity={55} tint="dark">
          {/* Hair-thin border overlay */}
          <View style={tbS.pillBorder} pointerEvents="none" />
          <View style={tbS.pillRow}>
            {left.map((r: any) => {
              const isActive = activeRoute === r.name;
              return (
                <TabBtn
                  key={r.key}
                  route={r}
                  isActive={isActive}
                  onPress={() => goToTab(r, isActive)}
                />
              );
            })}

            {/* Center gap — sits directly under the FAB */}
            <View style={tbS.fabGap} />

            {right.map((r: any) => {
              const isActive = activeRoute === r.name;
              return (
                <TabBtn
                  key={r.key}
                  route={r}
                  isActive={isActive}
                  onPress={() => goToTab(r, isActive)}
                />
              );
            })}
          </View>
        </BlurView>

      </View>
    </>
  );
}

const tbS = StyleSheet.create({
  // Outer floating container — absolutely pinned, floats above home indicator
  container: {
    position: 'absolute',
    left: 14, right: 14,
    alignItems: 'center',
  },

  // FAB lives above the pill; negative marginBottom overlaps it into the pill top
  fabOuter: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    marginBottom: -56,
  },
  fabBloom: {
    position: 'absolute',
    width: 110, height: 110, borderRadius: 55,
    backgroundColor: '#1a3a6e',
    // opacity is driven by bloomStyle (breathing animation 0.20–0.40)
    shadowColor: '#1a3a6e',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.30,
    shadowRadius: 24,
  },
  fabGlow: {
    shadowColor: FAB_COLOR,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.27,
    shadowRadius: 20,
    elevation: 14,
  },
  fab: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: FAB_COLOR,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.30)',
  },

  // Frosted pill
  pill: {
    width: '100%',
    borderRadius: 30,
    overflow: 'hidden',
  },
  pillBorder: {
    ...StyleSheet.absoluteFill,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
  },

  // Gap in the center of the pill row where the FAB sits above
  fabGap: { width: 68 },

  // Individual tab buttons
  tab: {
    flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3,
    paddingVertical: 4,
  },
  iconWrap: { alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 10, fontWeight: '600', letterSpacing: 0.3 },
});

// ─── Tab Layout ────────────────────────────────────────────────────────────────

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index"    options={{ title: 'Home'     }} />
      <Tabs.Screen name="train"    options={{ title: 'Train'    }} />
      <Tabs.Screen name="food"     options={{ title: 'Food'     }} />
      <Tabs.Screen name="progress" options={{ title: 'Progress' }} />
    </Tabs>
  );
}
