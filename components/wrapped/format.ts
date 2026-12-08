/**
 * Number formatting and icon choices for Redy Wrapped. lib/wrapped.ts carries
 * emoji for awards and time of day; the UI maps them to Ionicons here instead.
 */

import type { IconName } from '@/components/ui';
import type { WrappedData } from '@/lib/wrapped';

export const fmt = (n: number) => n.toLocaleString();

/** 12,345 → 12k, 1,234,567 → 1.2M. */
export const fmtBig = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`
  : n >= 10_000 ? `${Math.round(n / 1000)}k`
  : fmt(n);

export const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const AWARD_ICONS: Record<string, IconName> = {
  first: 'flag-outline',
  fifty: 'barbell-outline',
  century: 'ribbon-outline',
  halfmil: 'trending-up-outline',
  million: 'trophy-outline',
  pr10: 'locate-outline',
  pr25: 'flame-outline',
  streak8: 'link-outline',
  streak26: 'shield-checkmark-outline',
  early: 'sunny-outline',
  night: 'moon-outline',
  weekend: 'calendar-outline',
  together: 'people-outline',
  hours: 'stopwatch-outline',
};

export const awardIcon = (id: string): IconName => AWARD_ICONS[id] ?? 'medal-outline';

const TIME_ICONS: Record<string, IconName> = {
  'Early Bird': 'alarm-outline',
  'Morning Lifter': 'sunny-outline',
  'Midday Lifter': 'partly-sunny-outline',
  'After-Work Lifter': 'cloudy-night-outline',
  'Night Owl': 'moon-outline',
};

export const timeIcon = (label: string): IconName => TIME_ICONS[label] ?? 'time-outline';

/** Plain-text version of the share card, used when an image can't be shared. */
export function shareText(d: WrappedData): string {
  return `My ${d.year} on Redy: ${fmt(d.workouts)} workouts, ${fmtBig(d.totalVolume)} lbs moved, ${fmt(d.prCount)} PRs. ${d.archetype.title}.`;
}
