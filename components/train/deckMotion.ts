/**
 * The maths behind the Train tab's workout deck: where each card sits for a
 * given swipe progress, where a released swipe should land, and the spring
 * that takes it there.
 *
 * Everything is in a 393-point-wide reference space. The deck multiplies
 * distances by (its width / 393) when drawing, and divides finger movement by
 * the same factor before it gets here.
 *
 * Progress `p` runs from -1 (previous workout) through 0 (at rest) to +1 (next
 * workout). Every function is a worklet and touches nothing but numbers, so
 * the same code runs on the UI thread and in a plain Node check.
 */

/** Width of the reference space, in points. */
export const REF_WIDTH = 393;
/** Card and deck size in the reference space. */
export const CARD = { width: 302, height: 384, radius: 31 } as const;
export const DECK_HEIGHT = 422;
/** Finger travel, in reference points, that equals one whole step. */
export const DRAG_SPAN = 404;
/** A drag can never finish the step by itself: the spring does the rest. */
export const DRAG_LIMIT = 0.855;
/** With one workout there is nothing to swipe to, so it only gives a little. */
export const DRAG_LIMIT_SINGLE = 0.3;
/** Past this point a running step is finished early when a new swipe starts. */
export const NEARLY_DONE = 0.85;
/** Natural frequency of the spring (mass 1, stiffness 441, damping 42: no bounce). */
export const SPRING_W = 21;
/** The stationary fade used with Reduce Motion is quicker. */
export const SPRING_W_REDUCED = 46;

export interface Slot { x: number; y: number; angle: number; scale: number }

/** Resting places of the five cards, far left to far right. Index is slot + 2. */
export const SLOTS: readonly Slot[] = [
  { x: -52, y: 13, angle: -10, scale: 0.875 },
  { x: -28, y: 5, angle: -5.4, scale: 0.944 },
  { x: 0, y: 0, angle: 0, scale: 1 },
  { x: 29, y: 6, angle: 5.8, scale: 0.941 },
  { x: 54, y: 15, angle: 10.8, scale: 0.87 },
];

export interface Pose {
  x: number;
  y: number;
  /** Degrees, about the card's centre. */
  angle: number;
  scale: number;
  opacity: number;
  /** Opacity of the text and controls on the card. */
  content: number;
  z: number;
}

export function clamp(v: number, lo: number, hi: number): number {
  'worklet';
  return Math.min(hi, Math.max(lo, v));
}

export function smooth(x: number): number {
  'worklet';
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
}

export function mod(a: number, n: number): number {
  'worklet';
  return ((a % n) + n) % n;
}

/** How many cards are drawn for a list of `total` workouts: never more than five. */
export function cardCount(total: number): number {
  'worklet';
  return Math.min(5, Math.max(0, total));
}

/**
 * The slot of the card `place` steps after the active one, counting round the
 * `count` cards on screen. Five cards fill -2..2. Fewer leave the far slots
 * empty (4: -1..2, 3: -1..1, 2: 0..1) so no workout is ever drawn twice.
 */
export function slotAt(place: number, count: number): number {
  'worklet';
  const right = count >= 4 ? 2 : count >= 2 ? 1 : 0;
  return place <= right ? place : place - count;
}

function lerp(a: number, b: number, f: number): number {
  'worklet';
  return a + (b - a) * f;
}

/**
 * Where the card at `place` is drawn for progress `p`.
 * `reduced` is the Reduce Motion branch: nothing moves, the outgoing and the
 * incoming card cross-fade in the centre.
 */
export function cardPose(place: number, count: number, p: number, reduced: boolean): Pose {
  'worklet';
  const t = Math.abs(p);
  const d = p < 0 ? -1 : 1;
  const from = slotAt(place, count);
  const toPlace = count > 1 ? mod(place - d, count) : 0;
  const to = slotAt(toPlace, count);
  const a = SLOTS[from + 2];
  const b = SLOTS[to + 2];

  if (reduced) {
    if (place === 0) return { x: 0, y: 0, angle: 0, scale: 1, opacity: 1 - t, content: 1, z: 12 };
    if (toPlace === 0 && t > 0) return { x: 0, y: 0, angle: 0, scale: 1, opacity: t, content: 1, z: 9 };
    return { x: a.x, y: a.y, angle: a.angle, scale: a.scale, opacity: 1, content: 0, z: Math.abs(from) === 1 ? 4 : 3 };
  }

  // The card that was in front: it follows the finger off to the side, fades,
  // then comes back in at the edge of the fan with its text hidden.
  if (place === 0) {
    if (t < 0.82) {
      return {
        x: -DRAG_SPAN * p,
        y: 14 * t,
        angle: -10 * p,
        scale: 1 - 0.05 * t,
        opacity: 1 - smooth((t - 0.735) / 0.085),
        content: 1,
        z: 12,
      };
    }
    const u = smooth((t - 0.82) / 0.18);
    return {
      x: b.x - d * 20 * (1 - u),
      y: b.y + 6 * (1 - u),
      angle: b.angle - d * 4 * (1 - u),
      scale: b.scale - 0.08 * (1 - u),
      opacity: u,
      content: 0,
      z: 5,
    };
  }

  // The cards behind: each moves one slot along. The one that would leave the
  // fan fades out, crosses to the other end and fades back in.
  const f = smooth(t / 0.91);
  const incoming = toPlace === 0;
  const wraps = Math.abs(to - from) > 1;
  return {
    x: lerp(a.x, b.x, f),
    y: lerp(a.y, b.y, f),
    angle: lerp(a.angle, b.angle, f),
    scale: lerp(a.scale, b.scale, f),
    opacity: wraps ? 1 - Math.sin(Math.PI * f) : 1,
    content: incoming ? smooth(t / 0.47) : 0,
    z: incoming ? 9 : wraps ? 1 : Math.abs(to) === 1 ? 4 : 3,
  };
}

/** Progress while the finger is down. `translation` is in reference points, positive to the right. */
export function dragProgress(startP: number, translation: number, count: number): number {
  'worklet';
  const limit = count > 1 ? DRAG_LIMIT : DRAG_LIMIT_SINGLE;
  return clamp(startP - translation / DRAG_SPAN, -limit, limit);
}

/**
 * Smooths the finger's speed from raw samples. Speeds are in reference points
 * per millisecond, positive towards the next workout (a move to the left).
 * `gapMs` is the time since the sample before.
 */
export function filterVelocity(previous: number, newest: number, gapMs: number): number {
  'worklet';
  return gapMs > 85 ? newest : 0.33 * previous + 0.67 * newest;
}

/** The clock the swipe measures finger speed with, in milliseconds. */
export function nowMs(): number {
  'worklet';
  return Date.now();
}

/** A finger that has not moved sideways for this long has no speed left. */
export const VELOCITY_STALE_MS = 88;

export interface Release {
  /** -1 previous, 0 stay, +1 next. */
  goal: number;
  /** Starting speed of the spring, in progress units per second. */
  velocity: number;
}

/**
 * Where a released swipe goes.
 * @param p progress at release
 * @param v finger speed, reference points per millisecond, positive towards next
 * @param travel furthest sideways distance from touch-down, reference points
 * @param canceled the system took the touch away: always go back
 * @param count cards on screen (one card can only go back)
 */
export function releaseTarget(p: number, v: number, travel: number, canceled: boolean, count: number): Release {
  'worklet';
  const flick = travel > 11 && Math.abs(v) > 0.43 && v * p > 0;
  const farEnough = Math.abs(p * DRAG_SPAN) > 82 && v * p > -0.11;
  let goal = flick || farEnough ? Math.sign(p) : 0;
  if (canceled || count < 2) goal = 0;
  let velocity = clamp((v * 1000) / DRAG_SPAN, -3, 3);
  if (goal === 0 && p * velocity < 0) {
    velocity = Math.sign(velocity) * Math.min(Math.abs(velocity), Math.abs(p) * 20);
  }
  return { goal, velocity };
}

export interface SpringState { p: number; velocity: number; done: boolean }

/**
 * One frame of the critically damped spring towards `goal`. It settles with no
 * bounce; `done` means the step should be committed now.
 */
export function springStep(p: number, velocity: number, goal: number, seconds: number, w: number): SpringState {
  'worklet';
  const dt = clamp(seconds, 0.001, 0.04);
  const delta = p - goal;
  const k = velocity + w * delta;
  const decay = Math.exp(-w * dt);
  const nextP = goal + (delta + k * dt) * decay;
  const nextV = (velocity - w * k * dt) * decay;
  const done = (Math.abs(nextP - goal) < 0.004 && Math.abs(nextV) < 0.1) || Math.abs(nextP) >= 1;
  return { p: nextP, velocity: nextV, done };
}
