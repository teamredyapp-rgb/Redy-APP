// ─── Achievement Badge System ──────────────────────────────────────────────────
//
// All badge definitions live here. The `check()` function on each badge returns
// the unlock status and raw numbers so the UI can render progress bars without
// knowing anything about how each badge is calculated.

export type Tier         = 'Bronze' | 'Silver' | 'Gold' | 'Legendary';
export type BadgeCategory = 'Strength' | 'Cardio' | 'Consistency' | 'Nutrition' | 'Recovery' | 'XP';

export const TIER_COLOR: Record<Tier, string> = {
  Bronze:    '#cd7f32',
  Silver:    '#94a3b8',
  Gold:      '#ffd700',
  Legendary: '#c084fc',
};

export const TIER_GLOW: Record<Tier, string> = {
  Bronze:    '#a0522d',
  Silver:    '#64748b',
  Gold:      '#ff8c00',
  Legendary: '#a855f7',
};

export const CATEGORY_COLOR: Record<BadgeCategory, string> = {
  Strength:    '#f59e0b',
  Cardio:      '#4a90e2',
  Consistency: '#f97316',
  Nutrition:   '#3ecf8e',
  Recovery:    '#c084fc',
  XP:          '#ffd700',
};

export const CATEGORY_ICON: Record<BadgeCategory, string> = {
  Strength:    'barbell-outline',
  Cardio:      'flash-outline',
  Consistency: 'flame-outline',
  Nutrition:   'nutrition-outline',
  Recovery:    'moon-outline',
  XP:          'star-outline',
};

// ── User stats shape ────────────────────────────────────────────────────────────
// All fields represent the user's personal best or longest streak achieved.
// 0 means "never done / never achieved".

export interface UserStats {
  // Strength — personal best lifts in lbs
  benchPressMax:  number;
  squatMax:       number;
  deadliftMax:    number;
  ohpMax:         number;
  // Cardio — best times in minutes (0 = never completed)
  mileBestMin:    number;
  fiveKBestMin:   number;
  tenKBestMin:    number;
  // Consistency — longest streak ever in days
  maxLogStreak:   number;
  // Nutrition
  proteinGoalStreak: number; // consecutive days hitting protein goal
  calorieGoalStreak: number; // consecutive days within 100 cal of goal
  macroPerfectDays:  number; // total days hitting all three macros
  mealLogStreak:     number; // consecutive days logging every meal
  // Recovery
  sleepGoalStreak:        number; // consecutive nights ≥8 h sleep
  everPerfectScore:       boolean;
  recoveryCheckInStreak:  number; // consecutive daily check-ins
  mindBodyStreak:         number; // consecutive days logging mood+sleep+steps
  // Level
  level: number;
}

// ── Mock stats used on the Progress tab ────────────────────────────────────────
// Replace with real DB reads when backend data is available.
export const MOCK_STATS: UserStats = {
  benchPressMax:  185,
  squatMax:       275,
  deadliftMax:    315,
  ohpMax:         105,
  mileBestMin:    9.2,
  fiveKBestMin:   27,   // completed, best 27 min
  tenKBestMin:    0,    // never completed
  maxLogStreak:   14,
  proteinGoalStreak: 7,
  calorieGoalStreak: 8,
  macroPerfectDays:  1,
  mealLogStreak:     5,
  sleepGoalStreak:   3,
  everPerfectScore:  false,
  recoveryCheckInStreak: 12,
  mindBodyStreak:    2,
  level:             7,
};

// Mock unlock dates keyed by badge id (only for badges that are unlocked)
export const MOCK_UNLOCK_DATES: Record<string, string> = {
  'bench-bronze':       '2025-02-14',
  'squat-bronze':       '2025-01-30',
  'deadlift-bronze':    '2025-02-28',
  'ohp-bronze':         '2025-03-05',
  'mile-bronze':        '2025-03-10',
  'fivek-bronze':       '2024-11-20',
  'fivek-silver':       '2025-01-08',
  'streak-3':           '2025-03-01',
  'streak-7':           '2025-03-07',
  'protein-king':       '2025-03-15',
  'macro-maestro':      '2025-02-22',
};

// ── Badge definition type ───────────────────────────────────────────────────────

export interface BadgeDef {
  id:           string;
  category:     BadgeCategory;
  name:         string;
  tier:         Tier;
  description:  string;      // flavour copy shown in detail sheet
  requirement:  string;      // plain-English unlock condition
  isSpecial?:   boolean;     // Level 100 Immortal gets particle animation
  // Returns runtime values for progress display
  check: (s: UserStats) => {
    unlocked:     boolean;
    current:      number;
    target:       number;
    unit:         string;
    higherBetter: boolean; // false for time badges (lower = faster = better)
  };
}

export interface BadgeState extends BadgeDef {
  unlocked:   boolean;
  current:    number;
  target:     number;
  unit:       string;
  higherBetter: boolean;
  progress:   number;   // 0–1 clamped
  unlockedAt?: string;  // display date if unlocked
}

// ── All badge definitions ───────────────────────────────────────────────────────

export const BADGE_DEFS: BadgeDef[] = [

  // ── STRENGTH ────────────────────────────────────────────────────────────────

  // Bench Press Club
  { id: 'bench-bronze', category: 'Strength', name: 'Bench Press Club', tier: 'Bronze',
    description: 'First step into the big leagues — a 135 lb bench press marks your entry into serious training.',
    requirement: 'Bench press 135 lbs',
    check: s => ({ unlocked: s.benchPressMax >= 135, current: s.benchPressMax, target: 135, unit: 'lbs', higherBetter: true }) },
  { id: 'bench-silver', category: 'Strength', name: 'Bench Press Club', tier: 'Silver',
    description: 'A 225 lb bench press puts you in the top tier of gym-goers. Two plates is no joke.',
    requirement: 'Bench press 225 lbs',
    check: s => ({ unlocked: s.benchPressMax >= 225, current: s.benchPressMax, target: 225, unit: 'lbs', higherBetter: true }) },
  { id: 'bench-gold', category: 'Strength', name: 'Bench Press Club', tier: 'Gold',
    description: 'Three plates on the bench. You\'ve earned elite status among lifters.',
    requirement: 'Bench press 315 lbs',
    check: s => ({ unlocked: s.benchPressMax >= 315, current: s.benchPressMax, target: 315, unit: 'lbs', higherBetter: true }) },
  { id: 'bench-legendary', category: 'Strength', name: 'Bench Press Club', tier: 'Legendary',
    description: 'Four plates. A bench press that puts you among the strongest 1% of lifters on earth.',
    requirement: 'Bench press 405 lbs',
    check: s => ({ unlocked: s.benchPressMax >= 405, current: s.benchPressMax, target: 405, unit: 'lbs', higherBetter: true }) },

  // Squat Club
  { id: 'squat-bronze', category: 'Strength', name: 'Squat Club', tier: 'Bronze',
    description: '185 lbs below parallel. Your legs are no longer just for walking.',
    requirement: 'Back squat 185 lbs',
    check: s => ({ unlocked: s.squatMax >= 185, current: s.squatMax, target: 185, unit: 'lbs', higherBetter: true }) },
  { id: 'squat-silver', category: 'Strength', name: 'Squat Club', tier: 'Silver',
    description: 'Three wheels on each side. A squat that commands respect on the platform.',
    requirement: 'Back squat 315 lbs',
    check: s => ({ unlocked: s.squatMax >= 315, current: s.squatMax, target: 315, unit: 'lbs', higherBetter: true }) },
  { id: 'squat-gold', category: 'Strength', name: 'Squat Club', tier: 'Gold',
    description: 'Four plates squatted deep. You\'re built different.',
    requirement: 'Back squat 405 lbs',
    check: s => ({ unlocked: s.squatMax >= 405, current: s.squatMax, target: 405, unit: 'lbs', higherBetter: true }) },
  { id: 'squat-legendary', category: 'Strength', name: 'Squat Club', tier: 'Legendary',
    description: 'Nearly 500 lbs loaded on your back and driven to depth. Legendary doesn\'t begin to cover it.',
    requirement: 'Back squat 495 lbs',
    check: s => ({ unlocked: s.squatMax >= 495, current: s.squatMax, target: 495, unit: 'lbs', higherBetter: true }) },

  // Deadlift Club
  { id: 'dl-bronze', category: 'Strength', name: 'Deadlift Club', tier: 'Bronze',
    description: 'Pulling two and a quarter plates from the floor. The deadlift journey starts here.',
    requirement: 'Deadlift 225 lbs',
    check: s => ({ unlocked: s.deadliftMax >= 225, current: s.deadliftMax, target: 225, unit: 'lbs', higherBetter: true }) },
  { id: 'dl-silver', category: 'Strength', name: 'Deadlift Club', tier: 'Silver',
    description: 'Four wheels on the bar and you made it look easy. You\'re built to pull.',
    requirement: 'Deadlift 405 lbs',
    check: s => ({ unlocked: s.deadliftMax >= 405, current: s.deadliftMax, target: 405, unit: 'lbs', higherBetter: true }) },
  { id: 'dl-gold', category: 'Strength', name: 'Deadlift Club', tier: 'Gold',
    description: 'Nearly 500 lbs off the floor. Your posterior chain is a machine.',
    requirement: 'Deadlift 495 lbs',
    check: s => ({ unlocked: s.deadliftMax >= 495, current: s.deadliftMax, target: 495, unit: 'lbs', higherBetter: true }) },
  { id: 'dl-legendary', category: 'Strength', name: 'Deadlift Club', tier: 'Legendary',
    description: '585 lbs pulled clean. You have officially joined the ranks of the strongest humans alive.',
    requirement: 'Deadlift 585 lbs',
    check: s => ({ unlocked: s.deadliftMax >= 585, current: s.deadliftMax, target: 585, unit: 'lbs', higherBetter: true }) },

  // Overhead Press Club
  { id: 'ohp-bronze', category: 'Strength', name: 'OHP Club', tier: 'Bronze',
    description: '95 lbs pressed strict overhead. Your shoulders are a statement.',
    requirement: 'Overhead press 95 lbs',
    check: s => ({ unlocked: s.ohpMax >= 95, current: s.ohpMax, target: 95, unit: 'lbs', higherBetter: true }) },
  { id: 'ohp-silver', category: 'Strength', name: 'OHP Club', tier: 'Silver',
    description: 'A 135 lb strict press — a full barbell overhead puts you in rare company.',
    requirement: 'Overhead press 135 lbs',
    check: s => ({ unlocked: s.ohpMax >= 135, current: s.ohpMax, target: 135, unit: 'lbs', higherBetter: true }) },
  { id: 'ohp-gold', category: 'Strength', name: 'OHP Club', tier: 'Gold',
    description: '185 lbs locked out overhead. Raw overhead strength at its finest.',
    requirement: 'Overhead press 185 lbs',
    check: s => ({ unlocked: s.ohpMax >= 185, current: s.ohpMax, target: 185, unit: 'lbs', higherBetter: true }) },
  { id: 'ohp-legendary', category: 'Strength', name: 'OHP Club', tier: 'Legendary',
    description: 'Two wheels strict pressed overhead. You belong in the history books.',
    requirement: 'Overhead press 225 lbs',
    check: s => ({ unlocked: s.ohpMax >= 225, current: s.ohpMax, target: 225, unit: 'lbs', higherBetter: true }) },

  // ── CARDIO ───────────────────────────────────────────────────────────────────

  // Mile Run
  { id: 'mile-bronze', category: 'Cardio', name: 'Mile Run', tier: 'Bronze',
    description: 'Breaking the 10-minute mile is the first victory. Every runner starts somewhere.',
    requirement: 'Run 1 mile in under 10 minutes',
    check: s => ({
      unlocked: s.mileBestMin > 0 && s.mileBestMin < 10,
      current: s.mileBestMin || 10, target: 10, unit: 'min', higherBetter: false }) },
  { id: 'mile-silver', category: 'Cardio', name: 'Mile Run', tier: 'Silver',
    description: 'Eight minutes per mile. You\'re running at a pace that turns heads on the track.',
    requirement: 'Run 1 mile in under 8 minutes',
    check: s => ({
      unlocked: s.mileBestMin > 0 && s.mileBestMin < 8,
      current: s.mileBestMin || 10, target: 8, unit: 'min', higherBetter: false }) },
  { id: 'mile-gold', category: 'Cardio', name: 'Mile Run', tier: 'Gold',
    description: 'Sub-7 minute mile. You\'re operating at competitive runner level.',
    requirement: 'Run 1 mile in under 7 minutes',
    check: s => ({
      unlocked: s.mileBestMin > 0 && s.mileBestMin < 7,
      current: s.mileBestMin || 10, target: 7, unit: 'min', higherBetter: false }) },
  { id: 'mile-legendary', category: 'Cardio', name: 'Mile Run', tier: 'Legendary',
    description: 'A 6-minute mile puts you in the top fraction of a percent of all humans. Absolutely elite.',
    requirement: 'Run 1 mile in under 6 minutes',
    check: s => ({
      unlocked: s.mileBestMin > 0 && s.mileBestMin < 6,
      current: s.mileBestMin || 10, target: 6, unit: 'min', higherBetter: false }) },

  // 5K
  { id: 'fivek-bronze', category: 'Cardio', name: '5K Finisher', tier: 'Bronze',
    description: 'Finishing your first 5K is a moment you\'ll remember forever. You did it.',
    requirement: 'Complete a 5K run',
    check: s => ({
      unlocked: s.fiveKBestMin > 0,
      current: s.fiveKBestMin > 0 ? 1 : 0, target: 1, unit: 'completion', higherBetter: true }) },
  { id: 'fivek-silver', category: 'Cardio', name: '5K Finisher', tier: 'Silver',
    description: 'Under 30 minutes for a 5K — that\'s averaging a solid 9:40/mile pace.',
    requirement: 'Complete a 5K in under 30 minutes',
    check: s => ({
      unlocked: s.fiveKBestMin > 0 && s.fiveKBestMin < 30,
      current: s.fiveKBestMin || 99, target: 30, unit: 'min', higherBetter: false }) },
  { id: 'fivek-gold', category: 'Cardio', name: '5K Finisher', tier: 'Gold',
    description: 'A sub-25 5K is race-pace for most people. You\'re a runner, no question.',
    requirement: 'Complete a 5K in under 25 minutes',
    check: s => ({
      unlocked: s.fiveKBestMin > 0 && s.fiveKBestMin < 25,
      current: s.fiveKBestMin || 99, target: 25, unit: 'min', higherBetter: false }) },
  { id: 'fivek-legendary', category: 'Cardio', name: '5K Finisher', tier: 'Legendary',
    description: 'Sub-20 minute 5K. You\'re running at elite amateur and near-professional race pace.',
    requirement: 'Complete a 5K in under 20 minutes',
    check: s => ({
      unlocked: s.fiveKBestMin > 0 && s.fiveKBestMin < 20,
      current: s.fiveKBestMin || 99, target: 20, unit: 'min', higherBetter: false }) },

  // 10K
  { id: 'tenk-bronze', category: 'Cardio', name: '10K Finisher', tier: 'Bronze',
    description: 'Crossing the 10K finish line is a commitment to endurance. Respect.',
    requirement: 'Complete a 10K run',
    check: s => ({
      unlocked: s.tenKBestMin > 0,
      current: s.tenKBestMin > 0 ? 1 : 0, target: 1, unit: 'completion', higherBetter: true }) },
  { id: 'tenk-silver', category: 'Cardio', name: '10K Finisher', tier: 'Silver',
    description: '10K in under 65 minutes — a strong finishing pace for any distance runner.',
    requirement: 'Complete a 10K in under 65 minutes',
    check: s => ({
      unlocked: s.tenKBestMin > 0 && s.tenKBestMin < 65,
      current: s.tenKBestMin || 999, target: 65, unit: 'min', higherBetter: false }) },
  { id: 'tenk-gold', category: 'Cardio', name: '10K Finisher', tier: 'Gold',
    description: 'Sub-55 minute 10K. You\'re covering serious ground at race pace.',
    requirement: 'Complete a 10K in under 55 minutes',
    check: s => ({
      unlocked: s.tenKBestMin > 0 && s.tenKBestMin < 55,
      current: s.tenKBestMin || 999, target: 55, unit: 'min', higherBetter: false }) },
  { id: 'tenk-legendary', category: 'Cardio', name: '10K Finisher', tier: 'Legendary',
    description: 'A sub-45 minute 10K. You\'re holding a pace that most runners only dream about.',
    requirement: 'Complete a 10K in under 45 minutes',
    check: s => ({
      unlocked: s.tenKBestMin > 0 && s.tenKBestMin < 45,
      current: s.tenKBestMin || 999, target: 45, unit: 'min', higherBetter: false }) },

  // ── CONSISTENCY ──────────────────────────────────────────────────────────────

  { id: 'streak-3', category: 'Consistency', name: 'Streak Starter', tier: 'Bronze',
    description: 'Three days in a row. You\'ve started building the habit that changes everything.',
    requirement: 'Log activity 3 days in a row',
    check: s => ({ unlocked: s.maxLogStreak >= 3, current: s.maxLogStreak, target: 3, unit: 'days', higherBetter: true }) },
  { id: 'streak-7', category: 'Consistency', name: 'Week Warrior', tier: 'Silver',
    description: 'A full week of showing up. Most people quit long before this. You didn\'t.',
    requirement: 'Log activity 7 days in a row',
    check: s => ({ unlocked: s.maxLogStreak >= 7, current: s.maxLogStreak, target: 7, unit: 'days', higherBetter: true }) },
  { id: 'streak-30', category: 'Consistency', name: 'Monthly Legend', tier: 'Gold',
    description: '30 days without missing a single day. Your discipline is extraordinary.',
    requirement: 'Log activity 30 days in a row',
    check: s => ({ unlocked: s.maxLogStreak >= 30, current: s.maxLogStreak, target: 30, unit: 'days', higherBetter: true }) },
  { id: 'streak-100', category: 'Consistency', name: 'Centurion', tier: 'Legendary',
    description: '100 days. At this point fitness isn\'t something you do — it\'s who you are.',
    requirement: 'Log activity 100 days in a row',
    check: s => ({ unlocked: s.maxLogStreak >= 100, current: s.maxLogStreak, target: 100, unit: 'days', higherBetter: true }) },
  { id: 'streak-365', category: 'Consistency', name: 'Iron Will', tier: 'Legendary',
    description: 'An entire year without breaking your streak. You are literally unbreakable.',
    requirement: 'Log activity 365 days in a row',
    check: s => ({ unlocked: s.maxLogStreak >= 365, current: s.maxLogStreak, target: 365, unit: 'days', higherBetter: true }) },

  // ── NUTRITION ────────────────────────────────────────────────────────────────

  { id: 'protein-king', category: 'Nutrition', name: 'Protein King', tier: 'Gold',
    description: 'Seven consecutive days hitting your protein goal. Your muscles are saying thank you.',
    requirement: 'Hit your protein goal 7 days in a row',
    check: s => ({ unlocked: s.proteinGoalStreak >= 7, current: s.proteinGoalStreak, target: 7, unit: 'days', higherBetter: true }) },
  { id: 'calorie-master', category: 'Nutrition', name: 'Calorie Master', tier: 'Gold',
    description: 'Staying within 100 calories of your goal for 14 straight days is serious nutritional precision.',
    requirement: 'Stay within 100 cal of goal for 14 days straight',
    check: s => ({ unlocked: s.calorieGoalStreak >= 14, current: s.calorieGoalStreak, target: 14, unit: 'days', higherBetter: true }) },
  { id: 'macro-maestro', category: 'Nutrition', name: 'Macro Maestro', tier: 'Silver',
    description: 'All three macros hit on the same day. Perfect nutrition is a skill — and you have it.',
    requirement: 'Hit all 3 macro targets in a single day',
    check: s => ({ unlocked: s.macroPerfectDays >= 1, current: s.macroPerfectDays, target: 1, unit: 'day', higherBetter: true }) },
  { id: 'clean-week', category: 'Nutrition', name: 'Clean Week', tier: 'Silver',
    description: 'Logging every meal for 7 days straight means full visibility and full commitment to your nutrition.',
    requirement: 'Log every meal for 7 consecutive days',
    check: s => ({ unlocked: s.mealLogStreak >= 7, current: s.mealLogStreak, target: 7, unit: 'days', higherBetter: true }) },

  // ── RECOVERY ─────────────────────────────────────────────────────────────────

  { id: 'well-rested', category: 'Recovery', name: 'Well Rested', tier: 'Silver',
    description: 'Five nights of 8+ hours sleep in a row. You\'ve mastered the most underrated performance lever.',
    requirement: 'Log 8+ hours of sleep 5 nights in a row',
    check: s => ({ unlocked: s.sleepGoalStreak >= 5, current: s.sleepGoalStreak, target: 5, unit: 'nights', higherBetter: true }) },
  { id: 'perfect-score', category: 'Recovery', name: 'Perfect Score', tier: 'Legendary',
    description: 'A 10.0 recovery score is nearly impossible to achieve. You are operating at peak human function.',
    requirement: 'Achieve a 10.0 recovery score',
    check: s => ({ unlocked: s.everPerfectScore, current: s.everPerfectScore ? 1 : 0, target: 1, unit: 'score', higherBetter: true }) },
  { id: 'recovery-streak', category: 'Recovery', name: 'Recovery Streak', tier: 'Gold',
    description: 'Checking in every single day for 30 days. Self-awareness at this level is rare.',
    requirement: 'Complete daily check-in 30 days in a row',
    check: s => ({ unlocked: s.recoveryCheckInStreak >= 30, current: s.recoveryCheckInStreak, target: 30, unit: 'days', higherBetter: true }) },
  { id: 'mind-body', category: 'Recovery', name: 'Mind & Body', tier: 'Gold',
    description: 'Tracking mood, sleep, and steps every day for a week — true whole-body awareness.',
    requirement: 'Log mood, sleep & steps daily for 7 days',
    check: s => ({ unlocked: s.mindBodyStreak >= 7, current: s.mindBodyStreak, target: 7, unit: 'days', higherBetter: true }) },

  // ── XP & LEVEL ───────────────────────────────────────────────────────────────

  { id: 'level-10', category: 'XP', name: 'Level 10 Reached', tier: 'Bronze',
    description: 'Level 10 — you\'ve committed. The rank of Athlete is earned, not given.',
    requirement: 'Reach Level 10',
    check: s => ({ unlocked: s.level >= 10, current: s.level, target: 10, unit: 'level', higherBetter: true }) },
  { id: 'level-25', category: 'XP', name: 'Level 25 Reached', tier: 'Silver',
    description: 'Competitor rank. You\'ve outworked most people who ever opened this app.',
    requirement: 'Reach Level 25',
    check: s => ({ unlocked: s.level >= 25, current: s.level, target: 25, unit: 'level', higherBetter: true }) },
  { id: 'level-50', category: 'XP', name: 'Level 50 Reached', tier: 'Gold',
    description: 'Elite rank. Half a century of levels climbed through pure sweat and discipline.',
    requirement: 'Reach Level 50',
    check: s => ({ unlocked: s.level >= 50, current: s.level, target: 50, unit: 'level', higherBetter: true }) },
  { id: 'level-75', category: 'XP', name: 'Level 75 Reached', tier: 'Gold',
    description: 'Legend rank. You are in the top fraction of a percent of all Redy users.',
    requirement: 'Reach Level 75',
    check: s => ({ unlocked: s.level >= 75, current: s.level, target: 75, unit: 'level', higherBetter: true }) },
  { id: 'level-100', category: 'XP', name: 'Immortal', tier: 'Legendary',
    description: 'Level 100. You have ascended. There are no more tiers, no more ceilings. You built them all.',
    requirement: 'Reach Level 100',
    isSpecial: true,
    check: s => ({ unlocked: s.level >= 100, current: s.level, target: 100, unit: 'level', higherBetter: true }) },
];

// ── Compute runtime badge states ────────────────────────────────────────────────

export function computeBadges(
  stats: UserStats,
  unlockDates: Record<string, string> = {},
): BadgeState[] {
  return BADGE_DEFS.map(def => {
    const result   = def.check(stats);
    const { unlocked, current, target, unit, higherBetter } = result;

    let progress: number;
    if (unlocked) {
      progress = 1;
    } else if (!higherBetter) {
      // time badge: progress = target / current (both > 0), clamped
      progress = current > 0 ? Math.min(0.99, target / current) : 0;
    } else {
      // higher-is-better: progress = current / target
      progress = target > 0 ? Math.min(0.99, current / target) : 0;
    }

    return {
      ...def,
      unlocked,
      current,
      target,
      unit,
      higherBetter,
      progress,
      unlockedAt: unlocked ? (unlockDates[def.id] ?? undefined) : undefined,
    };
  });
}

// ── Helpers used by UI ──────────────────────────────────────────────────────────

export function badgeCount(stats: UserStats): { unlocked: number; total: number } {
  const all = computeBadges(stats);
  return { unlocked: all.filter(b => b.unlocked).length, total: all.length };
}

export function recentBadges(badges: BadgeState[], n = 3): BadgeState[] {
  return badges
    .filter(b => b.unlocked && b.unlockedAt)
    .sort((a, b) => (b.unlockedAt ?? '').localeCompare(a.unlockedAt ?? ''))
    .slice(0, n);
}

export function formatProgress(badge: BadgeState): string {
  const { current, target, unit, higherBetter, unlocked } = badge;
  if (unlocked) return 'Unlocked!';
  if (unit === 'completion') return current === 0 ? 'Not yet completed' : 'Completed';
  if (!higherBetter) {
    // time badge — show gap
    const gap = current - target;
    return `${current.toFixed(1)} / ${target} min — ${gap.toFixed(1)} min faster to go`;
  }
  const gap = target - current;
  return `${current.toLocaleString()} / ${target.toLocaleString()} ${unit} — ${gap.toLocaleString()} to go`;
}
