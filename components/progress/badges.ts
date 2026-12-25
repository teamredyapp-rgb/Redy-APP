/** What a badge says and looks like. No badge logic lives here. */

import type { BadgeCategory, BadgeState, Tier, UserStats } from '@/lib/achievements';
import type { IconName } from '@/components/ui';

const TIER_ORDER: Tier[] = ['Bronze', 'Silver', 'Gold', 'Legendary'];

export const CATEGORIES: ('All' | BadgeCategory)[] = ['All', 'Strength', 'Cardio', 'Consistency', 'Nutrition', 'Recovery', 'XP'];
export const CATEGORY_LABEL: Record<(typeof CATEGORIES)[number], string> = {
  All: 'All', Strength: 'Strength', Cardio: 'Cardio', Consistency: 'Streaks', Nutrition: 'Food', Recovery: 'Recovery', XP: 'Levels',
};

/** Light, middle and dark of each metal. */
export const METAL: Record<Tier, readonly [string, string, string]> = {
  Bronze: ['#F3BE93', '#CD8B5A', '#7E4A2A'],
  Silver: ['#F6F8FB', '#C3C9D3', '#79818F'],
  Gold: ['#FFE596', '#E9B949', '#9A6C12'],
  Legendary: ['#E2DAFF', '#A48BFF', '#5B3FD6'],
};
export const metalFill = (tier: Tier) => {
  const [a, b, c] = METAL[tier];
  return `linear-gradient(150deg, ${a} 4%, ${b} 38%, ${c} 72%, ${b} 100%)`;
};

// ─── On the plate ──────────────────────────────────────────────────────────────

/** "bench-gold" belongs to "bench", "streak-30" to "streak". */
const group = (badge: BadgeState) => badge.id.replace(/-(bronze|silver|gold|legendary|\d+)$/, '');

const ICONS: Record<string, IconName> = {
  mile: 'walk-outline', fivek: 'walk-outline', tenk: 'walk-outline',
  'streak-30': 'ribbon-outline', 'calorie-master': 'locate-outline', 'macro-maestro': 'locate-outline',
  'clean-week': 'restaurant-outline', 'perfect-score': 'heart-outline', 'mind-body': 'heart-outline', level: 'flash-outline',
};
const CATEGORY: Record<BadgeCategory, IconName> = {
  Strength: 'barbell-outline', Cardio: 'walk-outline', Consistency: 'flame-outline', Nutrition: 'nutrition-outline', Recovery: 'moon-outline', XP: 'flash-outline',
};
export const badgeIcon = (badge: BadgeState): IconName => ICONS[badge.id] ?? ICONS[group(badge)] ?? CATEGORY[badge.category];

/** The number you have to hit. */
export function plateNumber(badge: BadgeState): string {
  switch (group(badge)) {
    case 'fivek': return '5K';
    case 'tenk': return '10K';
    case 'mile': return '1 mi';
    case 'well-rested': return '8 h';
    case 'macro-maestro': return '3';
    case 'perfect-score': return '10';
    default: return String(badge.target);
  }
}

// ─── In words ──────────────────────────────────────────────────────────────────

const RUNS: Record<string, keyof UserStats> = { mile: 'mileBestMin', fivek: 'fiveKBestMin', tenk: 'tenKBestMin' };
const NOT_COUNTED: Record<string, string> = {
  'fivek-bronze': 'Run 5 km', 'tenk-bronze': 'Run 10 km', 'macro-maestro': 'Hit all 3 macros', 'perfect-score': 'Score a 10 in recovery',
};
const unitWord = (badge: BadgeState) => (badge.unit === 'lbs' ? 'lb' : badge.unit);

/** Run badges hold a made-up time until a run is logged. */
const notRun = (badge: BadgeState, stats: UserStats) => {
  const key = RUNS[group(badge)];
  return !!key && !stats[key];
};

/** 0 to 1 for the ring. Nothing logged yet is an empty ring. */
export const badgeShare = (badge: BadgeState, stats: UserStats) =>
  (badge.unlocked ? 1 : notRun(badge, stats) || badge.current <= 0 ? 0 : badge.progress);

/** What is under a badge you don't have yet: "190 of 225 lb". */
export function progressText(badge: BadgeState, stats: UserStats): string {
  if (NOT_COUNTED[badge.id]) return NOT_COUNTED[badge.id];
  if (!badge.higherBetter) return notRun(badge, stats) ? `Under ${badge.target} min` : `${badge.current.toFixed(1)} min, under ${badge.target}`;
  if (badge.category === 'XP') return `Level ${badge.current} of ${badge.target}`;
  return `${badge.current} of ${badge.target} ${unitWord(badge)}`;
}

/** The goal of a badge, for "Next badge at 405 lb". */
function goalText(badge: BadgeState): string {
  if (badge.category === 'XP') return `level ${badge.target}`;
  if (!badge.higherBetter) return `under ${badge.target} min`;
  return `${badge.target} ${unitWord(badge)}`;
}

const DID: Record<string, (lb: number) => string> = {
  bench: lb => `You benched ${lb} lb.`,
  squat: lb => `You squatted ${lb} lb.`,
  dl: lb => `You pulled ${lb} lb off the floor.`,
  ohp: lb => `You pressed ${lb} lb overhead.`,
};

/** What you did, and what comes after it. */
export function earnedText(badge: BadgeState, badges: readonly BadgeState[]): string {
  const did = DID[group(badge)]?.(badge.target) ?? `${badge.description.split(/[.]\s/)[0].replace(/\.$/, '').replace(/ — /g, ', ')}.`;
  const next = ladder(badge, badges).find(b => !b.unlocked);
  return next ? `${did} Next badge at ${goalText(next)}.` : did;
}

/** Every step of the same badge, the easiest first. */
export function ladder(badge: BadgeState, badges: readonly BadgeState[]): BadgeState[] {
  const same = badges.filter(b => group(b) === group(badge));
  return same.length > 1 ? same : [];
}

/** The three steps to show: the one before this badge, itself and the ones after, as far as there are any. */
export function threeSteps(badge: BadgeState, badges: readonly BadgeState[]): BadgeState[] {
  const steps = ladder(badge, badges);
  const at = steps.findIndex(b => b.id === badge.id);
  const from = Math.max(0, Math.min(at - 1, steps.length - 3));
  return steps.slice(from, from + 3);
}

// ─── Order ─────────────────────────────────────────────────────────────────────

const RECENT = 3;

/**
 * One plate per badge name: the three earned last, then the next step of every other one,
 * then those with nothing left to earn.
 */
export function badgeTiles(badges: readonly BadgeState[]): BadgeState[] {
  const recent: BadgeState[] = [];
  const earned = badges.filter(b => b.unlocked)
    .sort((a, b) => (b.unlockedAt ?? '').localeCompare(a.unlockedAt ?? '') || TIER_ORDER.indexOf(b.tier) - TIER_ORDER.indexOf(a.tier));
  for (const b of earned) if (recent.length < RECENT && !recent.some(r => r.name === b.name)) recent.push(b);

  const byName = new Map<string, BadgeState[]>();
  for (const b of badges) if (!recent.some(r => r.name === b.name)) byName.set(b.name, [...(byName.get(b.name) ?? []), b]);
  const rest = [...byName.values()].map(list => list.find(b => !b.unlocked) ?? list[list.length - 1]);
  return [...recent, ...rest.filter(b => !b.unlocked), ...rest.filter(b => b.unlocked)];
}

/** The best first: by metal, then by how recent it is. */
export const byWorth = (a: BadgeState, b: BadgeState) =>
  TIER_ORDER.indexOf(b.tier) - TIER_ORDER.indexOf(a.tier) || (b.unlockedAt ?? '').localeCompare(a.unlockedAt ?? '');

/** "2026-12-03" as a local date, not midnight in London, which can be the day before. */
export function longDate(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}
