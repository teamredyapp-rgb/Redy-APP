/**
 * The app's logging sheets and the one way to open them from anywhere inside
 * the tabs:
 *   const { openMenu, openCheckIn, openWeight } = useLogSheets();
 *
 * - Log menu: the + button. The same list on every tab.
 * - Daily check-in: sleep, energy, soreness and mood (this is where sleep is logged).
 * - Weight.
 * - Create a custom exercise (a second page of the log menu).
 */

import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { DONE_BAR_ID } from '@/components/KeyboardDoneBar';
import { SaveToast, type ToastStatus } from '@/components/SaveToast';
import { Button, ListRow, SectionLabel, Txt } from '@/components/ui';
import { BigNumberField, Chip, ChipWrap, StepSlider, TextField } from '@/components/ui/forms';
import { Sheet } from '@/components/ui/Sheet';
import { MUSCLE_GROUPS, type MuscleGroup } from '@/constants/exercises';
import { LINKUP_NAME } from '@/constants/social';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import {
  fetchProfile,
  fetchRecentWorkoutLogs,
  fetchWorkoutTemplates,
  insertCustomExercise,
  insertRecoveryLog,
  logWeight,
  type WorkoutTemplateWithExercises,
} from '@/lib/database';
import { refreshProgress, useProgress } from '@/lib/progressData';
import { QUICK_START_TEMPLATES } from '@/lib/quickStartTemplates';
import { emitUIEvent } from '@/lib/uiEvents';
import { kgToLbs, lbsToKg, weightLabel, type UnitSystem } from '@/lib/unitSystem';
import { haptic, space } from '@/theme';
import { useWorkoutLauncher } from './useWorkoutLauncher';

const EQUIPMENT_TYPES = [
  'Barbell', 'Dumbbell', 'Cable', 'Machine',
  'Bodyweight', 'Kettlebell', 'Resistance Band', 'Other',
] as const;

/** Time for one sheet to slide away before the next one opens. */
const SWAP_MS = 360;

// ─── Context ───────────────────────────────────────────────────────────────────

interface LogSheetsApi {
  openMenu: () => void;
  openCheckIn: () => void;
  openWeight: () => void;
}

const noop = () => {};
const LogSheetsContext = createContext<LogSheetsApi>({ openMenu: noop, openCheckIn: noop, openWeight: noop });

export function useLogSheets(): LogSheetsApi {
  return useContext(LogSheetsContext);
}

type SheetName = 'menu' | 'checkin' | 'weight' | null;

export function LogSheetsProvider({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<SheetName>(null);
  const close = useCallback(() => setSheet(null), []);

  const api = useMemo<LogSheetsApi>(() => ({
    openMenu: () => setSheet('menu'),
    openCheckIn: () => setSheet('checkin'),
    openWeight: () => setSheet('weight'),
  }), []);

  /** Close the menu, then open another sheet once it has slid away. */
  const swapTo = useCallback((next: Exclude<SheetName, null>) => {
    setSheet(null);
    setTimeout(() => setSheet(next), SWAP_MS);
  }, []);

  const logFood = useCallback(() => {
    setSheet(null);
    router.navigate('/food');
    // Food logging lives on the Food tab: go there and open its search
    setTimeout(() => emitUIEvent('food:search'), 400);
  }, []);

  return (
    <LogSheetsContext.Provider value={api}>
      {children}
      <LogMenuSheet
        visible={sheet === 'menu'}
        onClose={close}
        onFood={logFood}
        onCheckIn={() => swapTo('checkin')}
        onWeight={() => swapTo('weight')}
      />
      <CheckInSheet visible={sheet === 'checkin'} onClose={close} />
      <WeightSheet visible={sheet === 'weight'} onClose={close} />
    </LogSheetsContext.Provider>
  );
}

// ─── Daily check-in (sleep, energy, soreness, mood) ────────────────────────────

function CheckInSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { userId } = useAuth();
  const [sleep, setSleep] = useState(7);
  const [energy, setEnergy] = useState(7);
  const [soreness, setSoreness] = useState(3);
  const [mood, setMood] = useState(7);
  const [saveStatus, setSaveStatus] = useState<ToastStatus>(null);

  const handleSave = async () => {
    if (!userId) { onClose(); requireAccount(userId, 'checkin', { afterModal: true }); return; }
    haptic('success');
    // Wellness score: avg of sleep (normalised to 10), energy, inverted soreness, mood
    const score = Math.round(
      ((sleep / 1.2) + energy + (10 - soreness) + mood) / 4 * 10,
    ) / 10;

    setSaveStatus('saving');
    try {
      await insertRecoveryLog({
        user_id: userId,
        sleep_hours: sleep,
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
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Daily check-in"
      footer={
        <View style={{ gap: space.md }}>
          <SaveToast status={saveStatus} />
          <Button label="Save check-in" onPress={handleSave} loading={saveStatus === 'saving'} haptic="light" />
        </View>
      }
    >
      <View style={{ gap: space.xl, paddingTop: space.sm }}>
        <StepSlider label="Sleep" value={sleep} min={0} max={12} onChange={setSleep} unit=" h" />
        <StepSlider label="Energy" value={energy} min={1} max={10} onChange={setEnergy} unit=" / 10" />
        <StepSlider label="Soreness" value={soreness} min={1} max={10} onChange={setSoreness} unit=" / 10" />
        <StepSlider label="Mood" value={mood} min={1} max={10} onChange={setMood} unit=" / 10" />
      </View>
    </Sheet>
  );
}

// ─── Weight ────────────────────────────────────────────────────────────────────

function WeightSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { userId } = useAuth();
  const { data } = useProgress();
  const [weight, setWeight] = useState('');
  const [error, setError] = useState('');
  const [saveStatus, setSaveStatus] = useState<ToastStatus>(null);

  const units = (data?.profile?.unit_system ?? 'imperial') as UnitSystem;
  const lastLbs = data?.profile?.current_weight;

  // Start from the last saved weight each time the sheet opens
  const [wasVisible, setWasVisible] = useState(false);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setWeight(lastLbs ? String(units === 'metric' ? lbsToKg(lastLbs) : lastLbs) : '');
      setError('');
    }
  }

  const handleSave = async () => {
    if (!userId) { onClose(); requireAccount(userId, 'weight', { afterModal: true }); return; }
    const entered = parseFloat(weight);
    if (isNaN(entered) || entered <= 0) { setError('Enter your weight first.'); haptic('warning'); return; }
    haptic('success');

    setSaveStatus('saving');
    try {
      await logWeight(userId, units === 'metric' ? kgToLbs(entered) : entered);
      void refreshProgress(userId);
      setSaveStatus('saved');
      setTimeout(() => { setSaveStatus(null); onClose(); }, 1400);
    } catch {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus(null), 2400);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Log weight"
      footer={
        <View style={{ gap: space.md }}>
          <SaveToast status={saveStatus} />
          <Button label="Save weight" onPress={handleSave} loading={saveStatus === 'saving'} />
        </View>
      }
    >
      <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xl }}>
        <BigNumberField
          label="Body weight"
          unit={weightLabel(units)}
          value={weight}
          onChangeText={(t) => { setWeight(t); if (error) setError(''); }}
          inputAccessoryViewID={DONE_BAR_ID}
        />
        <Txt variant="sub" tone={error ? 'danger' : 'muted'}>{error || 'Your current body weight'}</Txt>
      </View>
    </Sheet>
  );
}

// ─── Log menu (the + button) ───────────────────────────────────────────────────

function LogMenuSheet({
  visible, onClose, onFood, onCheckIn, onWeight,
}: {
  visible: boolean;
  onClose: () => void;
  onFood: () => void;
  onCheckIn: () => void;
  onWeight: () => void;
}) {
  const { userId, session } = useAuth();
  const uid = userId ?? '';
  const launcher = useWorkoutLauncher(onClose);
  const [page, setPage] = useState<'menu' | 'create'>('menu');
  const [greeting, setGreeting] = useState('');
  const [templates, setTemplates] = useState<WorkoutTemplateWithExercises[]>([]);

  const email = session?.user?.email;
  useEffect(() => {
    if (!visible || !uid) return;
    let cancelled = false;
    (async () => {
      try {
        const [profile, saved, recent] = await Promise.all([
          fetchProfile(uid),
          fetchWorkoutTemplates(uid),
          fetchRecentWorkoutLogs(uid, 1),
        ]);
        if (cancelled) return;
        setTemplates(saved.slice(0, 4));

        const rawName = profile?.username ?? email?.split('@')[0] ?? '';
        const name = rawName ? `, ${rawName}` : '';
        const hour = new Date().getHours();
        const timeWord = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
        const last = recent[0];
        const daysAgo = last?.logged_at
          ? Math.floor((Date.now() - new Date(last.logged_at).getTime()) / 86_400_000)
          : null;

        if (daysAgo === 0) setGreeting(`You already trained today${name}. Nice work.`);
        else if (daysAgo === 1) setGreeting(`Rest day or back at it? Your call${name}.`);
        else if (daysAgo !== null && daysAgo >= 3) setGreeting(`It's been ${daysAgo} days${name}. Your ${QUICK_START_TEMPLATES[0].name} kit is ready.`);
        else setGreeting(`Good ${timeWord}${name}. Ready to train?`);
      } catch { /* the greeting and saved workouts are optional */ }
    })();
    return () => { cancelled = true; };
  }, [visible, uid, email]);

  const close = () => { setPage('menu'); onClose(); };

  return (
    <Sheet
      visible={visible}
      onClose={close}
      onBack={page === 'create' ? () => setPage('menu') : undefined}
      title={page === 'create' ? 'Create exercise' : 'Log'}
    >
      {page === 'create' ? (
        <Animated.View key="create" entering={FadeIn.duration(180)}>
          <CreateExerciseForm onSaved={close} />
        </Animated.View>
      ) : (
        <Animated.View key="menu" entering={FadeIn.duration(180)}>
      {!!greeting && <Txt variant="sub" tone="muted" style={{ marginBottom: space.md }}>{greeting}</Txt>}

      <SectionLabel>Quick log</SectionLabel>
      <ListRow icon="restaurant-outline" title="Food" sub="Search, scan a barcode or snap a photo" onPress={onFood} />
      <ListRow icon="moon-outline" title="Daily check-in" sub="Sleep, energy, soreness and mood" onPress={onCheckIn} />
      <ListRow icon="scale-outline" title="Weight" onPress={onWeight} divider={false} />

      <SectionLabel style={{ marginTop: space.xl }}>Train</SectionLabel>
      {launcher.isActive && (
        <ListRow icon="barbell-outline" title="Resume workout" sub="Continue your session in progress" onPress={launcher.resume} />
      )}
      <ListRow icon="add-circle-outline" title="Start empty workout" sub="Blank session, add exercises as you go" onPress={launcher.startBlank} />
      <ListRow
        icon="people-outline"
        title={`${LINKUP_NAME} with a partner`}
        sub="Train together live for bonus XP"
        onPress={() => {
          close();
          if (!requireAccount(userId, 'social', { afterModal: true })) return;
          haptic('medium');
          setTimeout(() => router.push('/partner'), 250);
        }}
      />
      <ListRow
        icon="create-outline"
        title="Create custom exercise"
        sub="Add it to your personal library"
        divider={false}
        onPress={() => {
          if (!userId) { close(); requireAccount(userId, 'exercise', { afterModal: true }); return; }
          setPage('create');
        }}
      />

      {templates.length > 0 && (
        <>
          <SectionLabel style={{ marginTop: space.xl }}>Your workouts</SectionLabel>
          {templates.map((tpl, i) => (
            <ListRow
              key={tpl.id}
              title={tpl.name}
              sub={`${tpl.exercises.length} exercises`}
              trailing="play-circle-outline"
              divider={i < templates.length - 1}
              accessibilityLabel={`Start ${tpl.name}`}
              onPress={() => launcher.startTemplate(tpl)}
            />
          ))}
        </>
      )}

      <SectionLabel style={{ marginTop: space.xl }}>Free kits</SectionLabel>
      {QUICK_START_TEMPLATES.map((kit, i) => (
        <ListRow
          key={kit.id}
          title={kit.name}
          sub={`${kit.exercises.length} exercises · ${kit.duration.replace('~', '')}`}
          trailing="play-circle-outline"
          divider={i < QUICK_START_TEMPLATES.length - 1}
          accessibilityLabel={`Start ${kit.name}`}
          onPress={() => launcher.startKit(kit)}
        />
      ))}
        </Animated.View>
      )}
    </Sheet>
  );
}

// ─── Create a custom exercise ──────────────────────────────────────────────────

function CreateExerciseForm({ onSaved }: { onSaved: () => void }) {
  const { userId } = useAuth();
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | ''>('');
  const [equipment, setEquipment] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (!name.trim()) { setError('Give the exercise a name.'); return; }
    if (!muscle) { setError('Pick a muscle group.'); return; }
    if (!equipment) { setError('Pick the equipment.'); return; }
    if (!userId) { setError('Sign in to save exercises.'); return; }
    setError('');
    setSaving(true);
    try {
      await insertCustomExercise({
        user_id: userId,
        name: name.trim(),
        primary_muscle_group: muscle,
        equipment_type: equipment,
        notes: notes.trim(),
      });
      haptic('success');
      onSaved();
    } catch (e: unknown) {
      setError((e as Error)?.message ?? "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ gap: space.xl, paddingTop: space.sm }}>
      <TextField label="Name" value={name} onChangeText={setName} placeholder="Cable fly" returnKeyType="done" />
      <View style={{ gap: space.sm }}>
        <Txt variant="subStrong">Muscle group</Txt>
        <ChipWrap>
          {MUSCLE_GROUPS.filter(mg => mg !== 'All').map(mg => (
            <Chip key={mg} label={mg} selected={muscle === mg} onPress={() => setMuscle(mg)} />
          ))}
        </ChipWrap>
      </View>
      <View style={{ gap: space.sm }}>
        <Txt variant="subStrong">Equipment</Txt>
        <ChipWrap>
          {EQUIPMENT_TYPES.map(eq => (
            <Chip key={eq} label={eq} selected={equipment === eq} onPress={() => setEquipment(eq)} />
          ))}
        </ChipWrap>
      </View>
      <TextField
        label="Notes" optional value={notes} onChangeText={setNotes}
        placeholder="Elbows soft, squeeze at the top" multiline numberOfLines={3}
        style={{ minHeight: 84, textAlignVertical: 'top' }}
      />
      <View style={{ gap: space.sm }}>
        {!!error && <Txt variant="sub" tone="danger">{error}</Txt>}
        <Button label="Save exercise" onPress={save} loading={saving} />
      </View>
    </View>
  );
}
