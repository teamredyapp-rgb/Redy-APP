/**
 * wrapped.ts — Redy Wrapped: a year of training, summed up.
 *
 * `fetchWrapped` loads the raw history; `computeWrapped` is pure so it can be
 * tested and re-run without the network. All weights are in lbs.
 */

import { supabase } from './supabase';
import { bestSide } from './sets';
import { levelFromXP, rankForLevel } from './xp';
import { playerCards } from './social';
import { liftGroup } from './muscles';
import type { LogExerciseDetail, WorkoutLog } from './database';

// ─── When Wrapped is "in season" ───────────────────────────────────────────────

/** Dec 1 → Jan 31. In January it shows the year that just ended. */
export function wrappedSeason(now = new Date()): { year: number; inSeason: boolean } {
  const m = now.getMonth();
  if (m === 11) return { year: now.getFullYear(),     inSeason: true };
  if (m === 0)  return { year: now.getFullYear() - 1, inSeason: true };
  return { year: now.getFullYear(), inSeason: false };
}

export const MIN_WORKOUTS_FOR_WRAPPED = 3;

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface Award {
  id:     string;
  title:  string;
  desc:   string;
  icon:   string; // emoji
  earned: boolean;
}

export interface WrappedData {
  year:        number;
  workouts:    number;
  activeDays:  number;
  hours:       number;
  totalVolume: number;
  totalSets:   number;
  totalReps:   number;
  /** Pounds moved in each month, January first. */
  monthVolume: number[];
  /** Workouts on each day of the week, Monday first. */
  dayCounts:   number[];
  /** Every lift of the year with its sets, for the colours on the body. */
  lifts:       { name: string; muscle: string; sets: number }[];
  /** Sets per muscle group, from most to least. */
  muscles:     { name: string; sets: number }[];
  favorite:    { name: string; muscle: string; sessions: number; sets: number; bestWeight: number; bestReps: string } | null;
  topMuscle:   { name: string; pct: number } | null;
  mostProgress:{ name: string; from: number; to: number; gain: number; gainPct: number; weeks: number } | null;
  prCount:     number;
  topLifts:    { name: string; weight: number; reps: string }[];
  favDay:      string | null;
  timeOfDay:   { label: string; emoji: string } | null;
  weekStreak:  number;
  bestMonth:   { name: string; workouts: number } | null;
  xpEarned:    number;
  level:       number;
  rank:        { title: string; icon: string };
  linkUps:     number;
  topPartner:  { id: string; name: string; sessions: number } | null;
  awards:      Award[];
  archetype:   { title: string; blurb: string; emoji: string };
  volumeCompare: string;
}

export interface WrappedRaw {
  workouts: WorkoutLog[];              // all history up to the end of the year
  xp:       { amount: number; created_at: string }[];
  linkUps:  { sessionId: string; partners: string[] }[];
  partnerNames: Map<string, string>;
}

// ─── Fetch ─────────────────────────────────────────────────────────────────────

export async function fetchWrapped(userId: string, year: number): Promise<WrappedData> {
  const end = new Date(year + 1, 0, 1).toISOString();
  const start = new Date(year, 0, 1).toISOString();

  const [w, x] = await Promise.all([
    supabase.from('workout_logs')
      .select('workout_name, duration, total_volume, sets_detail, logged_at')
      .eq('user_id', userId).lt('logged_at', end).order('logged_at', { ascending: true }),
    supabase.from('xp_logs').select('amount, created_at').eq('user_id', userId),
  ]);
  if (w.error) throw w.error;
  if (x.error) throw x.error;

  // Link Ups are optional (migration 003) — skip quietly if missing
  let linkUps: WrappedRaw['linkUps'] = [];
  let partnerNames = new Map<string, string>();
  try {
    const mine = await supabase.from('linkup_members')
      .select('session_id').eq('user_id', userId).not('finished_at', 'is', null)
      .gt('sets_done', 0).gte('joined_at', start).lt('joined_at', end);
    const ids = (mine.data ?? []).map(r => r.session_id as string);
    if (ids.length) {
      const all = await supabase.from('linkup_members').select('session_id, user_id, sets_done').in('session_id', ids);
      const bySession = new Map<string, string[]>();
      for (const r of all.data ?? []) {
        if (r.user_id === userId || !r.sets_done) continue;
        bySession.set(r.session_id, [...(bySession.get(r.session_id) ?? []), r.user_id]);
      }
      linkUps = [...bySession].map(([sessionId, partners]) => ({ sessionId, partners }));
      const cards = await playerCards([...new Set(linkUps.flatMap(l => l.partners))]);
      partnerNames = new Map([...cards].map(([id, c]) => [id, c.display_name]));
    }
  } catch { /* not set up yet */ }

  return computeWrapped(
    { workouts: (w.data ?? []) as WorkoutLog[], xp: x.data ?? [], linkUps, partnerNames },
    year,
  );
}

// ─── Compute ───────────────────────────────────────────────────────────────────

const DAYS   = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
                'August', 'September', 'October', 'November', 'December'];

const reps  = (v?: string) => parseInt(v ?? '', 10) || 0;
const num   = (v?: string) => parseFloat(v ?? '') || 0;

function setVol(s: LogExerciseDetail['sets'][number]): number {
  return num(s.weight) * reps(s.reps) + num(s.r_weight) * reps(s.r_reps);
}

/** Heaviest working set in one exercise entry. */
function bestSet(ex: LogExerciseDetail): { weight: number; reps: string } | null {
  let best: { weight: number; reps: string } | null = null;
  for (const s of ex.sets) {
    const side = bestSide(s.weight, s.reps, s.r_weight, s.r_reps);
    if (side.reps > 0 && side.weight > 0 && (!best || side.weight > best.weight)) best = { weight: side.weight, reps: String(side.reps) };
  }
  return best;
}

/** Monday-based week index, so streaks count calendar weeks. */
function weekIndex(d: Date): number {
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return Math.round(monday.getTime() / (7 * 86_400_000));
}

function timeBucket(h: number): { label: string; emoji: string } {
  if (h < 9)  return { label: 'Early Bird',   emoji: '🌅' };
  if (h < 12) return { label: 'Morning Lifter', emoji: '☀️' };
  if (h < 16) return { label: 'Midday Lifter',  emoji: '🌤️' };
  if (h < 20) return { label: 'After-Work Lifter', emoji: '🌆' };
  return             { label: 'Night Owl',    emoji: '🌙' };
}

/** "That's 2.1 space shuttles." */
export function compareVolume(lbs: number): string {
  const things: [number, string, string][] = [
    [4_500_000, 'space shuttle',  'space shuttles'],
    [970_000,   'jumbo jet',      'jumbo jets'],
    [330_000,   'blue whale',     'blue whales'],
    [13_000,    'elephant',       'elephants'],
    [4_000,     'car',            'cars'],
    [1_000,     'grand piano',    'grand pianos'],
  ];
  if (lbs < 1_000) return 'Every rep counted.';
  const [w, one, many] = things.find(([w]) => lbs >= w) ?? things[things.length - 1];
  const n = lbs / w;
  const shown = n >= 10 ? Math.round(n).toLocaleString() : n.toFixed(1).replace(/\.0$/, '');
  return `That is ${shown} ${shown === '1' ? one : many}.`;
}

export function computeWrapped(raw: WrappedRaw, year: number): WrappedData {
  const inYear = (iso?: string) => !!iso && new Date(iso).getFullYear() === year;
  const yearLogs = raw.workouts.filter(w => inYear(w.logged_at));

  // Totals
  let totalVolume = 0, totalSets = 0, totalReps = 0, seconds = 0;
  const days = new Set<string>();
  const dayCount = new Array(7).fill(0);
  const hourCount = new Map<string, number>();
  const monthCount = new Array(12).fill(0);
  const monthVolume: number[] = new Array(12).fill(0);
  const weeks = new Set<number>();
  let early = 0, late = 0, weekend = 0;

  // Per exercise
  type ExAgg = { name: string; muscle: string; sessions: number; sets: number; bests: { weight: number; at: Date }[]; best: { weight: number; reps: string } | null };
  const exAgg = new Map<string, ExAgg>();
  const muscleSets = new Map<string, number>();

  for (const w of yearLogs) {
    const d = new Date(w.logged_at!);
    days.add(d.toDateString());
    dayCount[d.getDay()]++;
    monthCount[d.getMonth()]++;
    weeks.add(weekIndex(d));
    const b = timeBucket(d.getHours());
    hourCount.set(b.label, (hourCount.get(b.label) ?? 0) + 1);
    if (d.getHours() < 8) early++;
    if (d.getHours() >= 20) late++;
    if (d.getDay() === 0 || d.getDay() === 6) weekend++;
    seconds += w.duration ?? 0;

    let logVol = 0;
    for (const ex of (w.sets_detail ?? []) as LogExerciseDetail[]) {
      const key = ex.name.toLowerCase();
      const agg = exAgg.get(key) ?? { name: ex.name, muscle: ex.muscle, sessions: 0, sets: 0, bests: [], best: null };
      agg.sessions++;
      agg.sets += ex.sets.length;
      const bs = bestSet(ex);
      if (bs) {
        agg.bests.push({ weight: bs.weight, at: d });
        if (!agg.best || bs.weight > agg.best.weight) agg.best = bs;
      }
      exAgg.set(key, agg);
      const group = liftGroup(ex.muscle);
      muscleSets.set(group, (muscleSets.get(group) ?? 0) + ex.sets.length);
      totalSets += ex.sets.length;
      for (const s of ex.sets) { totalReps += reps(s.reps) + reps(s.r_reps); logVol += setVol(s); }
    }
    const volume = Number(w.total_volume) || logVol;
    totalVolume += volume;
    monthVolume[d.getMonth()] += volume;
  }

  // PRs this year: a session that beats everything you'd logged before it
  const running = new Map<string, number>();
  let prCount = 0;
  for (const w of raw.workouts) {
    const thisYear = inYear(w.logged_at);
    for (const ex of (w.sets_detail ?? []) as LogExerciseDetail[]) {
      const key = ex.name.toLowerCase();
      const bs = bestSet(ex);
      if (!bs) continue;
      const prev = running.get(key) ?? 0;
      if (thisYear && prev > 0 && bs.weight > prev) prCount++;
      if (bs.weight > prev) running.set(key, bs.weight);
    }
  }

  // Favorite exercise
  const favAgg = [...exAgg.values()].sort((a, b) => b.sessions - a.sessions || b.sets - a.sets)[0];
  const favorite = favAgg
    ? { name: favAgg.name, muscle: favAgg.muscle, sessions: favAgg.sessions, sets: favAgg.sets, bestWeight: favAgg.best?.weight ?? 0, bestReps: favAgg.best?.reps ?? '' }
    : null;

  const muscleTotal = [...muscleSets.values()].reduce((a, b) => a + b, 0);
  const muscles = [...muscleSets].map(([name, sets]) => ({ name, sets })).filter(m => m.sets > 0).sort((a, b) => b.sets - a.sets);
  const topMuscle = muscleTotal ? { name: muscles[0].name, pct: Math.round((muscles[0].sets / muscleTotal) * 100) } : null;

  // Most progress: first session vs best since (3+ sessions, +5 lbs at least)
  let mostProgress: WrappedData['mostProgress'] = null;
  for (const a of exAgg.values()) {
    if (a.bests.length < 3) continue;
    const { weight: from, at: start } = a.bests[0];
    const top = a.bests.slice(1).reduce((x, y) => (y.weight > x.weight ? y : x));
    const to = top.weight;
    const gain = to - from;
    if (from <= 0 || gain < 5) continue;
    const gainPct = Math.round((gain / from) * 100);
    if (!mostProgress || gainPct > mostProgress.gainPct || (gainPct === mostProgress.gainPct && gain > mostProgress.gain)) {
      const weeks = Math.max(1, Math.round((top.at.getTime() - start.getTime()) / (7 * 86_400_000)));
      mostProgress = { name: a.name, from, to, gain, gainPct, weeks };
    }
  }

  const topLifts = [...exAgg.values()]
    .filter(a => a.best)
    .sort((a, b) => b.best!.weight - a.best!.weight)
    .slice(0, 3)
    .map(a => ({ name: a.name, weight: a.best!.weight, reps: a.best!.reps }));

  // Rhythm
  const favDayIdx = dayCount.indexOf(Math.max(...dayCount));
  const favTime = [...hourCount].sort((a, b) => b[1] - a[1])[0]?.[0];
  const timeOfDay = favTime ? [timeBucket(5), timeBucket(10), timeBucket(13), timeBucket(17), timeBucket(22)].find(t => t.label === favTime)! : null;

  const sortedWeeks = [...weeks].sort((a, b) => a - b);
  let weekStreak = 0, run = 0;
  sortedWeeks.forEach((wk, i) => { run = i > 0 && wk === sortedWeeks[i - 1] + 1 ? run + 1 : 1; weekStreak = Math.max(weekStreak, run); });

  const bestMonthIdx = monthCount.indexOf(Math.max(...monthCount));
  const bestMonth = yearLogs.length ? { name: MONTHS[bestMonthIdx], workouts: monthCount[bestMonthIdx] } : null;

  // XP
  const xpEarned = raw.xp.filter(x => inYear(x.created_at)).reduce((s, x) => s + x.amount, 0);
  const totalXP  = raw.xp.reduce((s, x) => s + x.amount, 0);
  const level    = levelFromXP(totalXP).level;

  // Link Ups
  const partnerCount = new Map<string, number>();
  for (const l of raw.linkUps) for (const p of l.partners) partnerCount.set(p, (partnerCount.get(p) ?? 0) + 1);
  const [tpId, tpN] = [...partnerCount].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const topPartner = tpId ? { id: tpId, name: raw.partnerNames.get(tpId) ?? 'Your partner', sessions: tpN } : null;

  const hours = Math.round(seconds / 360) / 10;
  const n = yearLogs.length;

  const awards: Award[] = [
    { id: 'first',    icon: '🚀', title: 'Liftoff',            desc: 'First workout of the year', earned: n >= 1 },
    { id: 'fifty',    icon: '💪', title: 'Committed',          desc: '50 workouts',                      earned: n >= 50 },
    { id: 'century',  icon: '💯', title: 'Century Club',       desc: '100 workouts',                     earned: n >= 100 },
    { id: 'halfmil',  icon: '🏋️', title: 'Half-Million',       desc: '500,000 lbs moved',                earned: totalVolume >= 500_000 },
    { id: 'million',  icon: '🌋', title: 'Million Pound Club', desc: '1,000,000 lbs moved',              earned: totalVolume >= 1_000_000 },
    { id: 'pr10',     icon: '🎯', title: 'PR Hunter',          desc: '10 PRs',                           earned: prCount >= 10 },
    { id: 'pr25',     icon: '🔥', title: 'PR Machine',         desc: '25 PRs',                           earned: prCount >= 25 },
    { id: 'streak8',  icon: '⛓️', title: 'Iron Streak',        desc: '8 weeks in a row',                 earned: weekStreak >= 8 },
    { id: 'streak26', icon: '🛡️', title: 'Unbroken',        desc: '26 weeks in a row',                earned: weekStreak >= 26 },
    { id: 'early',    icon: '🌅', title: 'Early Bird',         desc: '10 workouts before 8 am',          earned: early >= 10 },
    { id: 'night',    icon: '🌙', title: 'Night Owl',          desc: '10 workouts after 8 pm',           earned: late >= 10 },
    { id: 'weekend',  icon: '🗓️', title: 'Weekend Warrior',    desc: '20 weekend workouts',              earned: weekend >= 20 },
    { id: 'together', icon: '🤝', title: 'Better Together',    desc: '5 Link Ups',                       earned: raw.linkUps.length >= 5 },
    { id: 'hours',    icon: '⏱️', title: 'Time Under Tension', desc: '100 hours trained',                earned: hours >= 100 },
  ];

  const archetype =
    raw.linkUps.length >= 10 ? { emoji: '🤝', title: 'The Social Lifter', blurb: 'You made the gym a team sport.' }
    : prCount >= 25          ? { emoji: '🎯', title: 'The PR Hunter',     blurb: 'Every session was a chance to beat yourself.' }
    : weekStreak >= 20       ? { emoji: '🤖', title: 'The Machine',       blurb: 'You simply don’t miss weeks.' }
    : totalVolume >= 1_000_000 ? { emoji: '🌋', title: 'The Volume Monster', blurb: 'More weight moved than most people see in a lifetime.' }
    : timeOfDay?.label === 'Early Bird' ? { emoji: '🌅', title: 'The Sunrise Lifter', blurb: 'Done before most people wake up.' }
    : timeOfDay?.label === 'Night Owl'  ? { emoji: '🌙', title: 'The Night Shift',    blurb: 'When the gym empties out, you show up.' }
    : { emoji: '⚙️', title: 'The Grinder', blurb: 'Steady reps, real progress.' };

  return {
    year, workouts: n, activeDays: days.size, hours, totalVolume: Math.round(totalVolume), totalSets, totalReps,
    monthVolume, dayCounts: [...dayCount.slice(1), dayCount[0]], muscles,
    lifts: [...exAgg.values()].map(({ name, muscle, sets }) => ({ name, muscle, sets })),
    favorite, topMuscle, mostProgress, prCount, topLifts,
    favDay: n ? DAYS[favDayIdx] : null, timeOfDay, weekStreak, bestMonth,
    xpEarned, level, rank: rankForLevel(level),
    linkUps: raw.linkUps.length, topPartner,
    awards, archetype, volumeCompare: compareVolume(totalVolume),
  };
}
