/**
 * Names and numbers for the social features, kept in one place so they're easy
 * to rename or rebalance later.
 */

/** What partner workouts are called everywhere in the app. */
export const LINKUP_NAME = 'Link Up';

/** Short pitch shown on entry points. */
export const LINKUP_TAGLINE = 'Train together, each on your own phone.';

export const LINKUP_MAX_PEOPLE = 6;

/** Accent for everything social, so it reads as its own mode. */
export const LINKUP_COLOR    = '#ff4f8b';
export const LINKUP_GRADIENT = ['#ff4f8b', '#b14fff'] as const;

/** Must match claim_linkup_xp() in lib/migrations/003_friends_and_link_up.sql. */
export const LINKUP_XP = {
  together:   150, // you and at least one partner logged sets
  perPR:      50,  // per PR, up to 5
  maxPRs:     5,
  doublePR:   100, // you AND a partner both PR'd
  fullSquad:  75,  // 3+ people and everyone finished
} as const;

export const LINKUP_XP_RULES: { label: string; xp: string; icon: string }[] = [
  { label: 'Finish together',          xp: `+${LINKUP_XP.together}`,  icon: 'people' },
  { label: 'Every PR you hit',         xp: `+${LINKUP_XP.perPR}`,     icon: 'trending-up' },
  { label: 'Double PR: you both PR',   xp: `+${LINKUP_XP.doublePR}`,  icon: 'flame' },
  { label: 'Full squad (3+ finish)',   xp: `+${LINKUP_XP.fullSquad}`, icon: 'shield-checkmark' },
];

/**
 * Group colour during a Link Up: blue when it's you + one partner,
 * green when three or more are training together.
 */
export const GROUP_THEME = {
  duo:   { name: 'Duo',   color: '#4a90e2', shades: ['#2257c9', '#4a90e2', '#7cc4ff', '#3fe0ff'] },
  squad: { name: 'Squad', color: '#3ecf8e', shades: ['#0f9a63', '#3ecf8e', '#9cf6c8', '#c6ff6b'] },
} as const;

export function groupTheme(memberCount: number) {
  return memberCount >= 3 ? GROUP_THEME.squad : GROUP_THEME.duo;
}
