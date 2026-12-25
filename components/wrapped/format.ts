/** Words and numbers for Redy Wrapped. */

import type { WrappedData } from '@/lib/wrapped';

export const fmt = (n: number) => n.toLocaleString();

/** 12,345 → 12.3k, 498,000 → 498k, 1,234,567 → 1.2M. */
export const fmtBig = (n: number) => {
  const short = (x: number, digits: number) => x.toFixed(digits).replace(/\.0$/, '');
  return n >= 999_500 ? `${short(n / 1_000_000, n >= 10_000_000 ? 0 : 1)}M`
    : n >= 10_000 ? `${short(n / 1000, n >= 99_950 ? 0 : 1)}k`
    : fmt(n);
};

export const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const COUNT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** Up to twelve is written out. */
export const countWord = (n: number) => COUNT[n] ?? String(n);

/** 25 → "1 in 4", 41 → "41% of them". */
export function shareOf(pct: number): string {
  if (pct >= 48 && pct <= 52) return 'half of them';
  const one = 100 / pct;
  const whole = Math.round(one);
  return whole >= 3 && Math.abs(one - whole) <= 0.2 ? `1 in ${whole}` : `${pct}% of them`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "October, November and December". A long list only says where it starts and ends. */
export function monthList(names: readonly string[]): string {
  if (names.length > 3) return `the months from ${names[0]} to ${names[names.length - 1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** What one dot can stand for, in pounds. */
const DOT_STEPS = [100, 250, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000];
/** Twenty rows of 26. */
const MOST_DOTS = 520;

/** The year's weight as dots: what one is worth, and how many every month gets. */
export function dotsOf(monthVolume: readonly number[]): { each: number; months: { name: string; dots: number }[] } {
  const total = monthVolume.reduce((a, b) => a + b, 0);
  const each = DOT_STEPS.find(n => total / n <= MOST_DOTS) ?? DOT_STEPS[DOT_STEPS.length - 1];
  // Counted on the running total, so rounding never adds or loses a dot over the year
  let sum = 0;
  const months = monthVolume.map((v, i) => {
    const before = Math.round(sum / each);
    sum += v;
    return { name: MONTHS[i], dots: Math.round(sum / each) - before };
  }).filter(m => m.dots > 0);
  return { each, months };
}

/** Plain-text version of the share card, used when an image can't be shared. */
export function shareText(d: WrappedData): string {
  return `My ${d.year} on Redy: ${fmt(d.workouts)} workouts, ${fmtBig(d.totalVolume)} lb moved, ${fmt(d.prCount)} records. ${d.archetype.title}.`;
}
