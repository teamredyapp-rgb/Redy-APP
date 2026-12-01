/** XP → level / rank math, shared by Home, Progress and the badge system. */

export function xpForLevel(level: number): number {
  return Math.floor(1000 * Math.pow(1.1, level - 1));
}

export function levelFromXP(xp: number): {
  level: number; progress: number; xpIn: number; xpNeeded: number;
} {
  let level = 1;
  let remaining = xp;
  while (level < 100) {
    const needed = xpForLevel(level);
    if (remaining < needed) break;
    remaining -= needed;
    level++;
  }
  const xpNeeded = xpForLevel(Math.min(level, 100));
  return { level, progress: Math.min(remaining / xpNeeded, 1), xpIn: remaining, xpNeeded };
}

export function rankForLevel(level: number): { title: string; icon: string } {
  if (level >= 100) return { title: 'Immortal',   icon: '✨' };
  if (level >= 76)  return { title: 'Legend',     icon: '🔥' };
  if (level >= 51)  return { title: 'Elite',      icon: '⚡' };
  if (level >= 26)  return { title: 'Competitor', icon: '🏆' };
  if (level >= 11)  return { title: 'Athlete',    icon: '💪' };
  return                   { title: 'Rookie',     icon: '🌱' };
}
