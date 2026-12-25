/** Today, further down: food, what is behind the recovery score, body weight and the daily goals. */

import { Text, View } from 'react-native';

import { StepsRow } from '@/components/today/StepsRow';
import { Button, buttonLook, Icon, PressableScale, Txt } from '@/components/ui';
import { Bar, Big, Row, RowIcon, SectionTitle, statusColor, Unit } from '@/components/ui/figures';
import type { RecoveryLog } from '@/lib/database';
import type { NutritionTargets } from '@/lib/nutritionTargets';
import { font, makeStyles, space, useTheme, type Palette } from '@/theme';

// ─── Sleep, in words and colour ────────────────────────────────────────────────

/** "5 h 30", or "7 h" on the hour. */
export function sleepText(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return m ? `${h} h ${m}` : `${h} h`;
}

export function sleepColor(c: Palette, hours: number): string {
  if (hours >= 8) return c.accent;
  if (hours >= 7) return c.good;
  if (hours >= 6) return c.warn;
  return hours >= 5 ? c.orange : c.danger;
}

// ─── Food ──────────────────────────────────────────────────────────────────────

export interface DayFood { kcal: number; protein: number; carbs: number; fat: number }

export function FoodToday({ food, targets, onPress }: { food: DayFood; targets: NutritionTargets; onPress: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  const over = food.kcal - targets.kcal;
  const note = over > 0 ? `${over.toLocaleString()} cal over` : `${(-over).toLocaleString()} cal left`;
  const macros = [
    { label: 'Protein', value: food.protein, target: targets.protein, color: c.violet },
    { label: 'Carbs', value: food.carbs, target: targets.carbs, color: c.sky },
    { label: 'Fat', value: food.fat, target: targets.fat, color: c.orange },
  ];
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityLabel={`Food: ${food.kcal.toLocaleString()} of ${targets.kcal.toLocaleString()} calories, ${note}. ${
        macros.map(m => `${m.label} ${m.value} of ${m.target} grams`).join(', ')}`}
      accessibilityHint="Opens Food"
    >
      <SectionTitle first note={note} noteColor={over > 0 ? c.danger : undefined}>Food</SectionTitle>
      <View style={s.bigLine}>
        <Big size={84} black line={0.86}>{food.kcal.toLocaleString()}</Big>
        <Text maxFontSizeMultiplier={1.3} style={s.bigUnit}>of {targets.kcal.toLocaleString()} cal</Text>
      </View>
      <View style={{ marginTop: 12, marginBottom: 14 }}><Bar value={food.kcal / targets.kcal} /></View>
      <View style={{ flexDirection: 'row' }}>
        {macros.map((m, i) => (
          <View key={m.label} style={[s.macro, i > 0 && s.macroLine]}>
            <Big size={34} numberOfLines={1}>{m.value}<Unit>/{m.target} g</Unit></Big>
            <View style={{ marginTop: 7 }}><Bar height={7} value={m.target > 0 ? m.value / m.target : 0} color={m.color} /></View>
            <Txt variant="numSm" tone="muted" style={{ marginTop: 5 }}>{m.label}</Txt>
          </View>
        ))}
      </View>
    </PressableScale>
  );
}

// ─── Recovery ──────────────────────────────────────────────────────────────────

export function WhyRecovery({ latest, protein, proteinTarget, onCheckIn }: {
  latest: RecoveryLog | null; protein: number; proteinTarget: number; onCheckIn: () => void;
}) {
  const { c } = useTheme();
  const short = proteinTarget - protein;
  const proteinTone = statusColor(c, proteinTarget > 0 ? protein / proteinTarget : 0);
  const sleep = latest?.sleep_hours ?? null;
  const hours = sleep === null ? 0 : Math.floor(sleep);
  const minutes = sleep === null ? 0 : Math.round((sleep - hours) * 60);
  const tone = sleep === null ? c.textMuted : sleepColor(c, sleep);
  return (
    <View>
      {latest ? (
        <>
          <SectionTitle note="of 10">
            Why recovery is <Text style={{ color: statusColor(c, latest.score / 10) }}>{latest.score}</Text>
          </SectionTitle>
          <View style={{ marginBottom: 4 }}><Bar height={7} value={latest.score / 10} label="Recovery score" /></View>
        </>
      ) : <SectionTitle>Recovery</SectionTitle>}

      <Row
        first
        lead={<RowIcon name="moon-outline" color={tone} />}
        title="Sleep"
        sub={sleep === null ? 'Check in to get your score' : sleep >= 8 ? 'Pushed your score up' : sleep >= 7 ? 'Close to 8 hours' : 'Pulled your score down'}
        right={sleep === null
          ? <Button label="Check in" variant="violet" size="md" onPress={onCheckIn} />
          : (
            <Big size={26} color={tone} accessibilityLabel={`${hours} hours ${minutes} minutes`}>
              {hours}<Unit color={c.textSoft}>h</Unit>{minutes > 0 && <> {minutes}<Unit color={c.textSoft}>min</Unit></>}
            </Big>
          )}
      />
      <Row
        lead={<RowIcon name="nutrition-outline" color={proteinTone} />}
        title="Protein"
        sub={short > 0 ? `${short} g short of your target` : 'Target hit'}
        right={<Big size={26} color={proteinTone}>{protein}<Unit color={c.textSoft}>g</Unit></Big>}
      />
      <StepsRow />
    </View>
  );
}

// ─── Body weight ───────────────────────────────────────────────────────────────

const oneDecimal = (n: number) => String(Math.round(n * 10) / 10);

/** Weights are already in the person's own unit. `start` is where they were when they set out. */
export function BodyWeight({ now, goal, start, unit, onPress }: {
  now: number | null; goal: number | null; start: number | null; unit: string; onPress: () => void;
}) {
  const s = useStyles();
  if (now === null) {
    return (
      <View>
        <SectionTitle>Body weight</SectionTitle>
        <Row
          first title="No weigh-in yet" sub="Add one and follow it from here"
          right={<Button label="Add weight" variant="secondary" size="md" onPress={onPress} />}
        />
      </View>
    );
  }
  const from = start ?? now;
  const left = goal === null ? null : Math.abs(goal - now);
  // There once you have crossed the goal, whichever side you came from
  const there = goal !== null && (left! < 0.05 || (from !== goal && (goal - now) * (goal - from) < 0));
  const share = goal === null ? 0 : there ? 1 : from === goal ? 0 : Math.max(0, Math.min(1, (now - from) / (goal - from)));
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityLabel={`Body weight: ${oneDecimal(now)} ${unit}${goal === null ? '' : `, goal ${oneDecimal(goal)}`}`}
      accessibilityHint="Opens the weight log"
    >
      <SectionTitle note={goal === null ? 'Set a goal' : there ? 'Goal reached' : `${oneDecimal(left!)} ${unit} to go`}>Body weight</SectionTitle>
      <View style={s.bigLine}>
        <Big size={56} black>{oneDecimal(now)}</Big>
        <Text maxFontSizeMultiplier={1.3} style={s.bigUnit}>{unit} now{goal !== null && `, goal ${oneDecimal(goal)}`}</Text>
      </View>
      {goal !== null && <View style={{ marginTop: 10 }}><Bar height={7} value={share} /></View>}
    </PressableScale>
  );
}

// ─── Daily goals ───────────────────────────────────────────────────────────────

export interface GoalPill { label: string; done: boolean; over?: boolean; onPress: () => void }

export function DailyGoals({ goals }: { goals: readonly GoalPill[] }) {
  const { c } = useTheme();
  return (
    <View>
      <SectionTitle note="100 XP each" noteColor={c.violet}>Daily goals</SectionTitle>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {goals.map(g => {
          const look = buttonLook(c, g.done ? 'primary' : g.over ? 'danger' : 'outline', 'md');
          return (
            <PressableScale
              key={g.label}
              onPress={g.onPress}
              disabled={g.done}
              accessibilityLabel={g.done ? `${g.label} goal claimed today` : `Mark ${g.label} goal done for 100 XP`}
              style={[look.box, { flex: g.done ? 1.33 : 1, paddingHorizontal: space.sm }]}
            >
              {g.done && <Icon name="checkmark" size={20} color={look.fg} />}
              <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={look.label}>{g.label}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  bigLine: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: space.sm },
  bigUnit: { fontFamily: font.semibold, fontSize: 17, lineHeight: 23, color: c.textSoft },
  macro: { flexGrow: 1, paddingRight: 10 },
  macroLine: { borderLeftWidth: 1, borderLeftColor: c.meterOff, paddingLeft: 14 },
}));
