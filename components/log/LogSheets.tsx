/**
 * The app's logging sheets and the one way to open them from anywhere inside
 * the tabs:
 *   const { openMenu, openCheckIn, openWeight } = useLogSheets();
 *
 * - Log menu: the + button. The same list on every tab.
 * - Daily check-in: sleep, energy, soreness and mood (this is where sleep is logged).
 * - Weight.
 * - New lift, opened from the menu.
 */

import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { TextInput, View } from 'react-native';

import { BodyThumb } from '@/components/BodyArt';
import { DONE_BAR_ID } from '@/components/KeyboardDoneBar';
import { SaveToast, type ToastStatus } from '@/components/SaveToast';
import { sleepColor } from '@/components/today/TodayDetails';
import { Button, Icon, PressableScale, Txt, type IconName } from '@/components/ui';
import { Big, RoundPlay, Row, RowIcon, SectionTitle, statusColor } from '@/components/ui/figures';
import { CellPicker } from '@/components/ui/forms';
import { Ruler } from '@/components/ui/Ruler';
import { Sheet } from '@/components/ui/Sheet';
import { liftCount } from '@/components/WorkoutCard';
import { LINKUP_NAME } from '@/constants/social';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { numberWidth } from '@/lib/bigNumber';
import { fetchWorkoutTemplates, insertRecoveryLog, logWeight, type WeightLog, type WorkoutTemplateWithExercises } from '@/lib/database';
import { buildPlans } from '@/lib/plans';
import { refreshProgress, useProgress } from '@/lib/progressData';
import { emitUIEvent } from '@/lib/uiEvents';
import { kgToLbs, lbsToKg, weightLabel, type UnitSystem } from '@/lib/unitSystem';
import { font, haptic, layout, space, useTheme } from '@/theme';
import { NewLiftSheet } from './NewLiftSheet';
import { useWorkoutLauncher } from './useWorkoutLauncher';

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

type SheetName = 'menu' | 'checkin' | 'weight' | 'lift' | null;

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
        onNewLift={() => swapTo('lift')}
      />
      <CheckInSheet visible={sheet === 'checkin'} onClose={close} />
      <WeightSheet visible={sheet === 'weight'} onClose={close} />
      <NewLiftSheet visible={sheet === 'lift'} onClose={close} />
    </LogSheetsContext.Provider>
  );
}

// ─── Daily check-in (sleep, energy, soreness, mood) ────────────────────────────

function CheckInSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c } = useTheme();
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
      title="Check-in"
      footer={
        <View style={{ gap: space.md }}>
          <SaveToast status={saveStatus} />
          <Button label="Save check-in" onPress={handleSave} loading={saveStatus === 'saving'} haptic="light" />
        </View>
      }
    >
      <CellPicker label="Sleep" value={sleep} min={0} cells={12} onChange={setSleep} unit={sleep === 1 ? 'hour' : 'hours'} color={sleepColor(c, sleep)} />
      <CellPicker label="Energy" value={energy} min={1} cells={10} onChange={setEnergy} unit="of 10" color={statusColor(c, energy / 10)} />
      <CellPicker label="Soreness" value={soreness} min={1} cells={10} onChange={setSoreness} unit="of 10" color={statusColor(c, (11 - soreness) / 10)} />
      <CellPicker label="Mood" value={mood} min={1} cells={10} onChange={setMood} unit="of 10" color={statusColor(c, mood / 10)} />
    </Sheet>
  );
}

// ─── Weight ────────────────────────────────────────────────────────────────────

const oneDecimal = (n: number) => Math.round(n * 10) / 10;

/** The weigh-in to compare with: the latest one that is about a week old or older. */
const WEEK_AGO_MS = 6 * 86_400_000;
function lastWeeksWeight(weights: readonly WeightLog[]): number | null {
  const before = Date.now() - WEEK_AGO_MS;
  const older = weights.filter(w => w.logged_at && Date.parse(w.logged_at) <= before);
  return older.length ? Number(older[older.length - 1].weight_lbs) : null;
}

const NUMBER_SIZE = 138;
/** The font needs a line this tall. What its digits don't fill is taken back from the space around it. */
const NUMBER_BOX = Math.ceil(NUMBER_SIZE * 1.2);
const NUMBER_TRIM = (NUMBER_SIZE * 0.8 - NUMBER_BOX) / 2;
/** As wide as what is typed, so the unit stays beside the number. */
const typedWidth = (text: string) =>
  text.split('').reduce((w, ch) => w + (/\d/.test(ch) ? numberWidth(+ch, NUMBER_SIZE) : NUMBER_SIZE * 0.24), 0) + 6;

/** In tenths. `start` is where the ruler stands for somebody who has never weighed in. */
const SCALE = {
  imperial: { min: 500, max: 7000, start: 1600 },
  metric: { min: 200, max: 3200, start: 725 },
} as const;

function WeightSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c } = useTheme();
  const { userId } = useAuth();
  const { data } = useProgress();
  const [weight, setWeight] = useState('');
  const [error, setError] = useState('');
  const [saveStatus, setSaveStatus] = useState<ToastStatus>(null);

  const units = (data?.profile?.unit_system ?? 'imperial') as UnitSystem;
  const unit = weightLabel(units);
  const inUnit = (lbs: number | null | undefined) => (lbs ? oneDecimal(units === 'metric' ? lbsToKg(Number(lbs)) : Number(lbs)) : null);
  const last = inUnit(data?.profile?.current_weight);
  const goal = inUnit(data?.profile?.goal_weight);
  const weekAgoLbs = useMemo(() => lastWeeksWeight(data?.weights ?? []), [data?.weights]);
  const weekAgo = inUnit(weekAgoLbs);

  // Start from the last saved weight each time the sheet opens
  const [wasVisible, setWasVisible] = useState(false);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) { setWeight(last === null ? '' : String(last)); setError(''); }
  }

  const { min, max, start } = SCALE[units];
  const entered = parseFloat(weight.replace(',', '.'));
  const onRuler = Math.min(max, Math.max(min, entered > 0 ? Math.round(entered * 10) : start));
  const change = weekAgo === null || !(entered > 0) ? null : oneDecimal(entered - weekAgo);
  const closer = goal !== null && weekAgo !== null && Math.abs(goal - entered) < Math.abs(goal - weekAgo);

  const edit = (text: string) => { setWeight(text); if (error) setError(''); };

  const handleSave = async () => {
    if (!userId) { onClose(); requireAccount(userId, 'weight', { afterModal: true }); return; }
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
      title="Weight"
      footer={
        <View style={{ gap: space.md }}>
          <SaveToast status={saveStatus} />
          <Button label="Save weight" onPress={handleSave} loading={saveStatus === 'saving'} />
        </View>
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', paddingTop: 16, paddingBottom: 4 }}>
        <TextInput
          accessibilityLabel={`Body weight in ${units === 'metric' ? 'kilograms' : 'pounds'}`}
          value={weight}
          onChangeText={edit}
          placeholder="0"
          placeholderTextColor={c.textMuted}
          selectionColor={c.accentFg}
          keyboardType="decimal-pad"
          selectTextOnFocus
          maxLength={5}
          maxFontSizeMultiplier={1}
          inputAccessoryViewID={DONE_BAR_ID}
          style={{
            fontFamily: font.displayBlack, fontSize: NUMBER_SIZE, letterSpacing: -1, color: c.text, textAlign: 'center', padding: 0,
            height: NUMBER_BOX, marginVertical: NUMBER_TRIM, width: typedWidth(weight || '0'),
          }}
        />
        <Txt variant="bodyStrong" tone="soft" maxFontSizeMultiplier={1.2} style={{ fontSize: 20, lineHeight: 24, marginBottom: -4 }}>{unit}</Txt>
      </View>
      <Txt variant="sub" tone={error ? 'danger' : 'muted'} style={{ fontSize: 16, lineHeight: 22, textAlign: 'center', marginTop: 12, marginBottom: 14 }}>
        {error || (
          <>
            {change === null ? 'Slide the ruler, or tap the number to type.'
              : change === 0 ? 'Same as last week.'
              : (
                <>
                  <Txt variant="bodyStrong" tone={closer ? 'accent' : 'soft'} style={{ fontSize: 16, lineHeight: 22 }}>
                    {change > 0 ? 'Up' : 'Down'} {Math.abs(change)} {unit}
                  </Txt> since last week.
                </>
              )}
            {goal !== null && ` Goal ${goal}.`}
          </>
        )}
      </Txt>
      <View style={{ marginHorizontal: -layout.screenPad }}>
        <Ruler
          value={onRuler} min={min} max={max} label="Body weight" valueText={`${onRuler / 10} ${unit}`}
          onChange={tenths => edit(String(tenths / 10))}
        />
      </View>
    </Sheet>
  );
}

// ─── Log menu (the + button) ───────────────────────────────────────────────────

/** What you log most: three square buttons at the top of the menu. */
function LogTile({ icon, title, sub, color, fill, onPress }: {
  icon: IconName; title: string; sub: string; color: string; fill: string; onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityLabel={title}
      accessibilityHint={sub}
      style={{
        flex: 1, minHeight: 128, justifyContent: 'space-between', gap: space.md, borderRadius: 20,
        paddingTop: 13, paddingHorizontal: 12, paddingBottom: 12, backgroundColor: fill,
        boxShadow: `inset 0px 1.5px 0px ${color}55, inset 0px 0px 0px 1px ${color}26`,
      }}
    >
      <Icon name={icon} size={22} color={color} />
      <View>
        <Big size={25} black color={color} numberOfLines={1} adjustsFontSizeToFit>{title}</Big>
        <Txt variant="sub" tone="soft" maxFontSizeMultiplier={1.3} style={{ fontSize: 14, lineHeight: 17.5, marginTop: 3 }}>{sub}</Txt>
      </View>
    </PressableScale>
  );
}

/** How many of your workouts the menu offers. All of them are on Train. */
const MENU_WORKOUTS = 3;

function LogMenuSheet({
  visible, onClose, onFood, onCheckIn, onWeight, onNewLift,
}: {
  visible: boolean;
  onClose: () => void;
  onFood: () => void;
  onCheckIn: () => void;
  onWeight: () => void;
  onNewLift: () => void;
}) {
  const { c } = useTheme();
  const { userId } = useAuth();
  const uid = userId ?? '';
  const { data } = useProgress();
  const launcher = useWorkoutLauncher(onClose);
  const [templates, setTemplates] = useState<WorkoutTemplateWithExercises[]>([]);

  useEffect(() => {
    if (!visible || !uid) return;
    let cancelled = false;
    fetchWorkoutTemplates(uid)
      .then(list => { if (!cancelled) setTemplates(list); })
      .catch(() => {}); // the starter kits show instead
    return () => { cancelled = true; };
  }, [visible, uid]);

  // Yours, the one you have gone longest without first. The starter kits until you have your own.
  const plans = useMemo(() => {
    const { mine, kits } = buildPlans(templates, data?.workouts ?? []);
    if (mine.length === 0) return kits;
    return [...mine].sort((a, b) => (a.lastDone ?? '').localeCompare(b.lastDone ?? '')).slice(0, MENU_WORKOUTS);
  }, [templates, data?.workouts]);

  const units = (data?.profile?.unit_system ?? 'imperial') as UnitSystem;
  const lbs = Number(data?.profile?.current_weight ?? 0);
  const lastWeight = lbs ? `${oneDecimal(units === 'metric' ? lbsToKg(lbs) : lbs)} ${weightLabel(units)}\nlast time` : 'Your first weigh-in';

  return (
    <Sheet visible={visible} onClose={onClose} title="Log">
      <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: 6 }}>
        <LogTile icon="restaurant-outline" title="Food" sub="Search, scan or photo" color={c.orange} fill="#24170A" onPress={onFood} />
        <LogTile icon="moon-outline" title="Check-in" sub="How you feel today" color={c.warn} fill="#221D0B" onPress={onCheckIn} />
        <LogTile icon="scale-outline" title="Weight" sub={lastWeight} color={c.sky} fill="#0C1D22" onPress={onWeight} />
      </View>

      {launcher.isActive && (
        <Row
          first chevron title="Resume workout" titleColor={c.accent} sub="Carry on with the one in progress"
          lead={<RowIcon name="barbell-outline" color={c.accent} />} onPress={launcher.resume}
        />
      )}
      <Row
        first={!launcher.isActive} chevron title="Start empty workout" sub="Add lifts as you go"
        lead={<RowIcon name="add" color={c.accent} />} onPress={launcher.startBlank}
      />
      <Row
        chevron title={`${LINKUP_NAME} with a partner`} titleColor={c.violet} sub="Train together live for bonus XP"
        lead={<RowIcon name="people-outline" />}
        onPress={() => {
          onClose();
          if (!requireAccount(userId, 'social', { afterModal: true })) return;
          haptic('medium');
          setTimeout(() => router.push('/partner'), 250);
        }}
      />
      <Row
        chevron title="Create your own lift" sub="Add it to your library" lead={<RowIcon name="create-outline" />}
        onPress={() => {
          if (!userId) { onClose(); requireAccount(userId, 'exercise', { afterModal: true }); return; }
          onNewLift();
        }}
      />

      <SectionTitle>{templates.length > 0 ? 'Your workouts' : 'Starter kits'}</SectionTitle>
      {plans.map((p, i) => (
        <Row
          key={p.id} first={i === 0} big whole lead={<BodyThumb look={p.look} />} title={p.name} sub={liftCount(p.lifts.length)}
          right={<RoundPlay />} accessibilityLabel={`Start ${p.name}`}
          onPress={() => (p.source.kind === 'mine' ? launcher.startTemplate(p.source.template) : launcher.startKit(p.source.kit))}
        />
      ))}
    </Sheet>
  );
}
