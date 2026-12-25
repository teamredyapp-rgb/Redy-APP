/**
 * Names and numbers for the social features, kept in one place so they're easy
 * to rename or rebalance later.
 */

/** What partner workouts are called everywhere in the app. */
export const LINKUP_NAME = 'Link Up';

export const LINKUP_MAX_PEOPLE = 6;

/** Must match claim_linkup_xp() in lib/migrations/010_link_up_xp_from_saved_workouts.sql. */
export const LINKUP_XP = {
  together:   150, // you and at least one partner finished, with a saved workout
  perPR:      50,  // per PR, up to 5
  maxPRs:     5,
  doublePR:   100, // you AND a partner both PR'd
  fullSquad:  75,  // 3+ people and everyone finished
} as const;

export const LINKUP_XP_RULES: { label: string; xp: string }[] = [
  { label: 'Finish together',           xp: `+${LINKUP_XP.together}` },
  { label: `Every record, up to ${LINKUP_XP.maxPRs}`, xp: `+${LINKUP_XP.perPR}` },
  { label: 'You both set a record',     xp: `+${LINKUP_XP.doublePR}` },
  { label: 'Three or more all finish',  xp: `+${LINKUP_XP.fullSquad}` },
];
