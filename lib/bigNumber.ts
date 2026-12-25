/** Geometry of a very big number: its outline at any size, and where there is room to write inside it. */

import { BIG_DIGITS } from '@/constants/bigDigits';

/** Outlines are drawn 1000 units to the letter size. */
const UNITS = 1000;

type Point = readonly [number, number];

/** Moves and scales an outline made of M, L, Q and Z with absolute points. */
const place = (path: string, dx: number, scale: number, x: number, y: number) =>
  path.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, px, py) => `${((+px + dx) * scale + x).toFixed(1)} ${(+py * scale + y).toFixed(1)}`);

/** The outline as closed rings of points, with curves cut into short lines. */
function rings(path: string): Point[][] {
  const out: Point[][] = [];
  let at: Point = [0, 0];
  for (const [, cmd, args] of path.matchAll(/([MLQZ])([^MLQZ]*)/g)) {
    const n = args.trim().split(/\s+/).map(Number);
    if (cmd === 'M') out.push([at = [n[0], n[1]]]);
    else if (cmd === 'L') out[out.length - 1].push(at = [n[0], n[1]]);
    else if (cmd === 'Q') {
      const [cx, cy, ex, ey] = n;
      const [sx, sy] = at;
      for (let i = 1; i <= 8; i++) {
        const t = i / 8, u = 1 - t;
        out[out.length - 1].push([u * u * sx + 2 * u * t * cx + t * t * ex, u * u * sy + 2 * u * t * cy + t * t * ey]);
      }
      at = [ex, ey];
    }
  }
  return out;
}

export interface BigNumber {
  path: string;
  top: number;
  width: number;
  height: number;
  /** Middle of the first digit's upright, when it is a 1. */
  stem: number;
  /** The stretches between left and right edges that are inside the digits all the way from `y1` to `y2`. */
  room: (y1: number, y2: number) => [number, number][];
}

/** Fits a number in `width` by `maxHeight`, centred on `centerX` or starting at `left`. `top` gets the height it came out at. */
export function bigNumber(n: number, { width, maxHeight, centerX, left: from, tracking, top }: {
  width: number; maxHeight: number;
  centerX?: number; left?: number;
  /** Space added between digits, in thousandths of the letter size. */
  tracking: number;
  top: (height: number) => number;
}): BigNumber {
  const digits = String(n).split('').map(d => BIG_DIGITS[+d]);
  const starts = digits.map((_, i) => digits.slice(0, i).reduce((x, d) => x + d.width + tracking, 0));
  const points = digits.flatMap((d, i) => rings(d.path).flat().map(([px, py]) => [px + starts[i], py]));
  const [left, right] = [Math.min(...points.map(p => p[0])), Math.max(...points.map(p => p[0]))];
  const [high, low] = [Math.min(...points.map(p => p[1])), Math.max(...points.map(p => p[1]))];
  const scale = Math.min(width / (right - left), maxHeight / (low - high));
  const height = (low - high) * scale;
  const y = top(height);
  const x = centerX === undefined ? (from ?? 0) - left * scale : centerX - ((left + right) / 2) * scale;
  const path = digits.map((d, i) => place(d.path, starts[i], scale, x, y - high * scale)).join('');

  const edges = rings(path).flatMap(r => r.map((p, i) => [p, r[(i + 1) % r.length]] as const));
  const inside = (at: number): [number, number][] => {
    const cuts = edges
      .filter(([a, b]) => (a[1] <= at) !== (b[1] <= at))
      .map(([a, b]) => a[0] + ((at - a[1]) / (b[1] - a[1])) * (b[0] - a[0]))
      .sort((a, b) => a - b);
    return cuts.flatMap((c, i): [number, number][] => (i % 2 === 0 && i + 1 < cuts.length ? [[c, cuts[i + 1]]] : []));
  };
  const room = (y1: number, y2: number) => {
    let open = inside(y1);
    for (let i = 1; i <= 6; i++) {
      const next = inside(y1 + ((y2 - y1) * i) / 6);
      open = open.flatMap(([a, b]) => next.map(([p, q]): [number, number] => [Math.max(a, p), Math.min(b, q)])).filter(([a, b]) => b > a);
    }
    return open;
  };
  return { path, top: y, width: (right - left) * scale, height, stem: x + 159 * scale, room };
}

/** How wide a number is when it is written at `size`. */
export const numberWidth = (n: number, size: number) =>
  String(n).split('').reduce((w, d) => w + BIG_DIGITS[+d].width, 0) * (size / UNITS);

/** How wide to make a field for a number that is typed at `size`, so its unit stays beside it. */
export const typedWidth = (text: string, size: number) =>
  text.split('').reduce((w, ch) => w + (/\d/.test(ch) ? numberWidth(+ch, size) : size * 0.24), 0) + 6;

/** How tall its digits stand. */
export const numberHeight = (size: number) => 0.8 * size;

/** A comma or a point next to the digits, as a share of the size. */
const MARK = 0.22;

/** How wide the letters and signs of Big Shoulders Black are, as a share of the size. */
const LETTERS: Record<string, number> = {
  A: 0.478, B: 0.472, C: 0.49, D: 0.495, E: 0.408, F: 0.406, G: 0.493, H: 0.485, I: 0.23, J: 0.453, K: 0.496, L: 0.402, M: 0.745,
  N: 0.543, O: 0.496, P: 0.47, Q: 0.496, R: 0.477, S: 0.474, T: 0.419, U: 0.487, V: 0.494, W: 0.8, X: 0.471, Y: 0.465, Z: 0.418,
  '+': 0.536, '-': 0.446, '%': 0.682, '&': 0.619, "'": 0.203, '.': MARK, ',': MARK, ' ': MARK,
};

/** How wide one line of text is at size 1. A letter this list doesn't know counts as an average one. */
const lineWidth = (text: string) =>
  [...text.toUpperCase()].reduce((w, ch) => w + (/\d/.test(ch) ? BIG_DIGITS[+ch].width / UNITS : LETTERS[ch] ?? 0.49), 0);

/** The size at which one line ("3,340", "498K") fits in `room`, never above `max`. */
export function fitLine(text: string, room: number, max: number): number {
  return Math.min(max, Math.floor(room / Math.max(lineWidth(text), MARK)));
}

/** The largest size at which no word of `text` is wider than `room`. */
export const widestWordFits = (text: string, room: number): number =>
  Math.floor(room / Math.max(...text.trim().split(/\s+/).map(lineWidth), MARK));

/** The size at which a name fits in `room` over at most `lines` lines, broken between words, never above `max`. */
export function fitName(name: string, room: number, max: number, lines = 2): number {
  const words = name.trim().split(/\s+/).map(lineWidth);
  const linesAt = (size: number) => {
    let count = 1;
    let used = 0;
    for (const w of words) {
      const need = used > 0 ? used + MARK + w : w;
      if (used > 0 && need * size > room) { count += 1; used = w; } else used = need;
    }
    return count;
  };
  let size = Math.min(max, widestWordFits(name, room));
  while (size > 24 && linesAt(size) > lines) size -= 2;
  return size;
}
