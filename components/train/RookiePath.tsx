/**
 * Programs: the Rookie Path card and its sheet. There is no way to buy or start
 * the plan yet, so the sheet is an honest preview marked "Coming soon". The
 * week list is kept for when the plan becomes available (IS_AVAILABLE).
 */

import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { PressableScale, SectionLabel, Txt } from '@/components/ui';
import { GlassFill } from '@/components/ui/Glass';
import { Sheet } from '@/components/ui/Sheet';
import { makeStyles, radius, space, useTheme } from '@/theme';

/** Wire to the real entitlement once a purchase flow exists. */
const IS_AVAILABLE: boolean = false;
/** The week the user is on, once the plan can be followed. */
const CURRENT_WEEK = 1;

interface RookieWeek { week: number; phase: string; days: number; split: string; note: string; xp: number }

const ROOKIE_WEEKS: RookieWeek[] = [
  { week: 1, phase: 'Foundation', days: 3, split: 'Full body A/B', note: "Don't overthink it. Show up, move the weight, go home.", xp: 500 },
  { week: 2, phase: 'Foundation', days: 3, split: 'Full body A/B', note: 'Your body is still learning the movements. Focus on form.', xp: 500 },
  { week: 3, phase: 'Foundation', days: 3, split: 'Full body A/B', note: 'By now the bar path should feel natural. Add 5 lbs on compounds.', xp: 500 },
  { week: 4, phase: 'Foundation', days: 3, split: 'Full body A/B', note: "Last week of full body. You've built a base. Own it.", xp: 500 },
  { week: 5, phase: 'Development', days: 4, split: 'Upper / lower', note: 'Welcome to the split. You earned this upgrade.', xp: 500 },
  { week: 6, phase: 'Development', days: 4, split: 'Upper / lower', note: 'Keep rest times honest: 90 s on compounds, 60 s on isolation.', xp: 500 },
  { week: 7, phase: 'Development', days: 4, split: 'Upper / lower', note: 'Add a set where you feel strong. Progressive overload is king.', xp: 500 },
  { week: 8, phase: 'Development', days: 4, split: 'Upper / lower', note: 'Volume peak for this phase. You should feel the work.', xp: 500 },
  { week: 9, phase: 'Strength', days: 5, split: 'Push / pull / legs', note: 'PPL is the real deal. Welcome to the big leagues.', xp: 500 },
  { week: 10, phase: 'Strength', days: 5, split: 'Push / pull / legs', note: 'Aim for 2 to 3 reps in reserve on every working set.', xp: 500 },
  { week: 11, phase: 'Strength', days: 5, split: 'Push / pull / legs', note: 'Volume peaks here. Push hard, deload is next week.', xp: 500 },
  { week: 12, phase: 'Deload', days: 3, split: 'Full body (light)', note: 'Drop the weight 40%, keep the movement. Your body heals here.', xp: 500 },
];

const TOTAL_XP = ROOKIE_WEEKS.reduce((n, w) => n + w.xp, 0);

/** Consecutive weeks of the same phase, for the phase overview. */
const PHASES = ROOKIE_WEEKS.reduce<{ phase: string; from: number; to: number; days: number; split: string }[]>((list, w) => {
  const last = list[list.length - 1];
  if (last && last.phase === w.phase) last.to = w.week;
  else list.push({ phase: w.phase, from: w.week, to: w.week, days: w.days, split: w.split });
  return list;
}, []);

const FEATURES = [
  `${ROOKIE_WEEKS.length} weeks of structured training`,
  'Progressive overload built into every session',
  `${PHASES.length} phases, from full body to a real split`,
  `+${TOTAL_XP.toLocaleString()} XP when you finish`,
  'Plain-English coaching notes each week',
];

// ─── Card ──────────────────────────────────────────────────────────────────────

export function RookiePathCard({ onPress }: { onPress: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={`Rookie Path, your first ${ROOKIE_WEEKS.length} weeks. ${IS_AVAILABLE ? '' : 'Coming soon.'}`}
      accessibilityHint="Shows what the plan contains"
      style={s.card}
    >
      <GlassFill radius={radius.lg} />
      <View style={s.cardHead}>
        <Txt variant="heading" style={s.flex}>Rookie Path</Txt>
        {!IS_AVAILABLE && <Txt variant="label" tone="muted">Coming soon</Txt>}
      </View>
      <Txt variant="numSm" tone="muted">{ROOKIE_WEEKS.length} weeks · +{TOTAL_XP.toLocaleString()} XP</Txt>
      <Txt variant="sub" tone="muted" style={s.cardBody}>
        A structured beginner plan that takes you from your first session to your first real split.
      </Txt>
      <View style={s.cardFoot}>
        <Txt variant="subStrong" tone="accent">{IS_AVAILABLE ? 'View program' : "See what's in the plan"}</Txt>
        <Ionicons name="chevron-forward" size={18} color={c.accentFg} />
      </View>
    </PressableScale>
  );
}

// ─── Sheet ─────────────────────────────────────────────────────────────────────

function PhaseRows() {
  const s = useStyles();
  return (
    <>
      {PHASES.map((p, i) => (
        <View key={p.phase} style={[s.row, i > 0 && s.rowDivider]}>
          <Txt variant="numSm" tone="muted" style={s.weeks}>{p.from === p.to ? p.from : `${p.from}–${p.to}`}</Txt>
          <View style={s.flex}>
            <Txt variant="bodyStrong">{p.phase}</Txt>
            <Txt variant="sub" tone="muted">{p.days} days a week · {p.split}</Txt>
          </View>
        </View>
      ))}
    </>
  );
}

function WeekList() {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <>
      {ROOKIE_WEEKS.map((w, i) => {
        const done = w.week < CURRENT_WEEK;
        const current = w.week === CURRENT_WEEK;
        const locked = w.week > CURRENT_WEEK + 1;
        return (
          <View
            key={w.week}
            style={[s.row, i > 0 && s.rowDivider]}
            accessible
            accessibilityLabel={`Week ${w.week}, ${w.phase}. ${w.days} days a week, ${w.split}. ${done ? 'Done' : current ? 'This week' : locked ? 'Locked' : ''}`}
          >
            <View style={[s.weekDot, current && s.weekDotCurrent]}>
              {done
                ? <Ionicons name="checkmark" size={16} color={c.accentFg} />
                : <Txt variant="numSm" tone={current ? 'onAccent' : 'muted'}>{w.week}</Txt>}
            </View>
            <View style={s.flex}>
              <Txt variant="bodyStrong" tone={locked ? 'muted' : 'text'}>
                Week {w.week} · {w.phase}{current ? ' · this week' : ''}
              </Txt>
              <Txt variant="sub" tone="muted">{w.days} days a week · {w.split} · +{w.xp} XP</Txt>
              {!locked && <Txt variant="sub" style={s.note}>{w.note}</Txt>}
            </View>
            {locked && <Ionicons name="lock-closed-outline" size={18} color={c.textMuted} />}
          </View>
        );
      })}
    </>
  );
}

export function RookiePathSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <Sheet visible={visible} onClose={onClose} title="Rookie Path">
      {IS_AVAILABLE ? <WeekList /> : (
        <>
          <Txt variant="body">
            A {ROOKIE_WEEKS.length}-week beginner program with progressive overload built in. It takes you from zero to
            your first real split.
          </Txt>

          <SectionLabel style={s.label}>What the plan contains</SectionLabel>
          {FEATURES.map(f => (
            <View key={f} style={s.feature}>
              <Ionicons name="checkmark-circle-outline" size={22} color={c.accentFg} />
              <Txt variant="body" style={s.flex}>{f}</Txt>
            </View>
          ))}

          <SectionLabel style={s.label}>Phases</SectionLabel>
          <PhaseRows />

          <View style={s.soon}>
            <Ionicons name="time-outline" size={22} color={c.textMuted} />
            <View style={s.flex}>
              <Txt variant="bodyStrong">Coming soon</Txt>
              <Txt variant="sub" tone="muted">
                Rookie Path can&apos;t be started yet. The free kits and your own workouts are ready in the meantime.
              </Txt>
            </View>
          </View>
        </>
      )}
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  flex: { flex: 1 },
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.xs },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  cardBody: { marginTop: space.xs },
  cardFoot: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.md, minHeight: 24 },

  label: { marginTop: space.xl, marginBottom: space.sm },
  feature: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: space.xs + 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: space.md },
  rowDivider: { borderTopWidth: 1, borderTopColor: c.line },
  weeks: { width: 48, paddingTop: 2 },
  note: { marginTop: space.xs },
  weekDot: {
    width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.panelHi,
  },
  weekDotCurrent: { backgroundColor: c.accent },
  soon: {
    flexDirection: 'row', alignItems: 'flex-start', gap: space.md,
    marginTop: space.xl, paddingTop: space.lg, borderTopWidth: 1, borderTopColor: c.line,
  },
}));
