/** Display helpers for badges on the Progress screen. No badge logic lives here. */

import {
  CATEGORY_ICON,
  formatProgress,
  type BadgeCategory,
  type BadgeState,
  type Tier,
  type UserStats,
} from '@/lib/achievements';
import type { IconName } from '@/components/ui';

export const TIER_ORDER: Tier[] = ['Bronze', 'Silver', 'Gold', 'Legendary'];

export const CATEGORIES: ('All' | BadgeCategory)[] = ['All', 'Strength', 'Cardio', 'Consistency', 'Nutrition', 'Recovery', 'XP'];

export function categoryIcon(category: BadgeCategory, filled = false): IconName {
  const name = CATEGORY_ICON[category];
  return (filled ? name.replace(/-outline$/, '') : name) as IconName;
}

// Run badges use a placeholder time when no run has been logged; without this
// check a never-run badge would show as almost complete.
const RUN_STAT: Record<string, keyof UserStats> = {
  mile: 'mileBestMin',
  fivek: 'fiveKBestMin',
  tenk: 'tenKBestMin',
};

function noRunLogged(badge: BadgeState, stats: UserStats): boolean {
  const key = RUN_STAT[badge.id.split('-')[0]];
  return !!key && !stats[key];
}

/** 0 to 1 for the badge's meter. Nothing logged yet reads as empty. */
export function badgeProgress(badge: BadgeState, stats: UserStats): number {
  if (badge.unlocked) return 1;
  if (noRunLogged(badge, stats) || badge.current <= 0) return 0;
  return badge.progress;
}

/** Plain-language progress line for a locked badge. */
export function badgeProgressText(badge: BadgeState, stats: UserStats): string {
  if (noRunLogged(badge, stats)) return 'No runs logged yet';
  return formatProgress(badge).replace(' — ', ' · ');
}

/** "2026-12-03" as a local date (not UTC midnight, which can show the day before). */
export function parseDay(key: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : new Date(key);
}

export function shortDate(key: string): string {
  return parseDay(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function longDate(key: string): string {
  return parseDay(key).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

export interface BadgeFamily { badge: BadgeState; earned: number; tiers: number }

/**
 * One tile per badge family (Bronze to Legendary): the next tier to earn, or
 * the top tier once all are earned.
 */
export function badgeFamilies(badges: BadgeState[]): BadgeFamily[] {
  const byName = new Map<string, BadgeState[]>();
  for (const b of badges) byName.set(b.name, [...(byName.get(b.name) ?? []), b]);
  return [...byName.values()].map(list => {
    const sorted = [...list].sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
    return {
      badge: sorted.find(b => !b.unlocked) ?? sorted[sorted.length - 1],
      earned: sorted.filter(b => b.unlocked).length,
      tiers: sorted.length,
    };
  });
}
