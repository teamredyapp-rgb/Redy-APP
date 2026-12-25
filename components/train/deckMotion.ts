/**
 * The maths behind the Train tab's workout deck: where each card sits for a
 * given swipe progress, where a released swipe should land, and the spring
 * that takes it there.
 *
 * Progress `p` runs from -1 (previous workout) through 0 (at rest) to +1 (next
 * workout). Every function is a worklet and touches nothing but numbers, so
 * the same code runs on the UI thread and in a plain Node check.
 */

/** Finger travel that equals one whole step, as a share of the deck's width: just past the edge of the screen. */
const SPAN = 1.03;
/** A drag can never finish the step by itself: the spring does the rest. */
const DRAG_LIMIT = 0.855;
/** With one workout there is nothing to swipe to, so it only gives a little. */
const DRAG_LIMIT_SINGLE = 0.3;
/** Past this point a running step is finished early when a new swipe starts. */
export const NEARLY_DONE = 0.85;
/** Natural frequency of the spring (mass 1, stiffness 441, damping 42: no bounce). */
export const SPRING_W = 21;
/** The stationary fade used with Reduce Motion is quicker. */
export const SPRING_W_REDUCED = 46;

/**
 * Card views in the deck. Three show at rest: the front one and the edges of the
 * next two. One waits off the left side (the previous workout) and one behind
 * the pile (three ahead), so whichever way you swipe the next picture is ready.
 */
export const VIEWS = 5;
/** Space left and right of the front card, and how far the cards behind it are set in. */
export const FRONT = { left: 12, right: 46 } as const;
/** The cards behind, nearest first: distance from the deck's right edge, and from its top and bottom. */
const BEHIND: readonly { right: number; inset: number }[] = [{ right: 12, inset: 18 }, { right: 1, inset: 40 }, { right: 1, inset: 58 }];
/** The tilt of a card on its way off the side, in degrees. */
const TILT = 6;

/** Deck size on this screen, in points. */
export interface DeckSize { width: number; height: number }

export interface Pose {
  /** Distance of the card's centre from where the front card's is. */
  x: number;
  y: number;
  /** Degrees, about the card's centre. */
  angle: number;
  scale: number;
  opacity: number;
  /** 1 as the front card, 0 as a dim edge behind it: moves the picture and its light. */
  front: number;
  /** Opacity of the words and buttons on the card. */
  content: number;
  /** Opacity of the name that runs down the edge of the card behind. */
  spine: number;
  z: number;
}

function clamp(v: number, lo: number, hi: number): number {
  'worklet';
  return Math.min(hi, Math.max(lo, v));
}

function smooth(x: number): number {
  'worklet';
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
}

export function mod(a: number, n: number): number {
  'worklet';
  return ((a % n) + n) % n;
}

/** The slot of the card `place` steps after the front one: 0 in front, 1 to 3 behind it, -1 off the left side. */
export function slotAt(place: number): number {
  'worklet';
  return place === VIEWS - 1 ? -1 : place;
}

export function spanOf(size: DeckSize): number {
  'worklet';
  return size.width * SPAN;
}

function lerp(a: number, b: number, f: number): number {
  'worklet';
  return a + (b - a) * f;
}

/** A card at rest in a slot. A slot the list is too short to fill stays empty, so no workout is ever drawn twice. */
function restAt(slot: number, size: DeckSize, total: number): Pose {
  'worklet';
  if (slot === -1) return { x: -spanOf(size), y: 0, angle: -TILT, scale: 1, opacity: 1, front: 1, content: 1, spine: 0, z: 12 };
  if (slot === 0) return { x: 0, y: 0, angle: 0, scale: 1, opacity: 1, front: 1, content: 1, spine: 0, z: 9 };
  const { right, inset } = BEHIND[slot - 1];
  const scale = Math.max(0.5, (size.height - 2 * inset) / Math.max(1, size.height));
  const card = size.width - FRONT.left - FRONT.right;
  return {
    x: size.width - right - (card * scale) / 2 - (FRONT.left + card / 2),
    y: 0, angle: 0, scale,
    opacity: slot < 3 && slot < total ? 1 : 0,
    front: 0, content: 0, spine: slot === 1 ? 1 : 0, z: 5 - slot,
  };
}

/**
 * Where the card at `place` is drawn for progress `p`.
 * `reduced` is the Reduce Motion branch: nothing moves, the outgoing and the
 * incoming card cross-fade in front.
 */
export function cardPose(place: number, p: number, size: DeckSize, total: number, reduced: boolean): Pose {
  'worklet';
  const t = Math.abs(p);
  const d = p < 0 ? -1 : 1;
  const from = slotAt(place);
  const a = restAt(from, size, total);
  // A card alone in the deck only gives a little: nothing comes in after it
  if (t === 0 || (total < 2 && from !== 0)) return a;
  const to = slotAt(mod(place - d, VIEWS));

  if (reduced) {
    if (from === 0) return { ...a, opacity: 1 - t, z: 12 };
    if (to === 0) return { ...restAt(0, size, total), opacity: t };
    return a;
  }

  const b = restAt(to, size, total);
  // Between the front and the left side a card follows the finger exactly
  if (from + to === -1) {
    return { ...a, x: lerp(a.x, b.x, t), angle: lerp(a.angle, b.angle, t), z: 12 };
  }
  // Round the back, from one hidden place to the other
  if (Math.abs(to - from) > 1) return { ...a, opacity: 0 };

  // The pile: every card moves one slot along
  const f = smooth(t / 0.91);
  return {
    x: lerp(a.x, b.x, f), y: 0, angle: 0,
    scale: lerp(a.scale, b.scale, f),
    opacity: lerp(a.opacity, b.opacity, f),
    front: lerp(a.front, b.front, f),
    content: to === 0 ? smooth((t - 0.2) / 0.5) : from === 0 ? 1 - smooth(t / 0.4) : 0,
    spine: to === 1 ? smooth((t - 0.5) / 0.5) : from === 1 ? 1 - smooth(t / 0.3) : 0,
    z: to === 0 || from === 0 ? 9 : 5 - Math.min(from, to),
  };
}

/** Progress while the finger is down. `translation` is positive to the right. */
export function dragProgress(startP: number, translation: number, span: number, total: number): number {
  'worklet';
  const limit = total > 1 ? DRAG_LIMIT : DRAG_LIMIT_SINGLE;
  return clamp(startP - translation / span, -limit, limit);
}

/**
 * Smooths the finger's speed from raw samples. Speeds are in points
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
 * @param v finger speed, points per millisecond, positive towards next
 * @param travel furthest sideways distance from touch-down, points
 * @param canceled the system took the touch away: always go back
 * @param total workouts in the deck (a single one can only go back)
 */
export function releaseTarget(p: number, v: number, travel: number, canceled: boolean, span: number, total: number): Release {
  'worklet';
  const flick = travel > 11 && Math.abs(v) > 0.43 && v * p > 0;
  const farEnough = Math.abs(p * span) > 82 && v * p > -0.11;
  let goal = flick || farEnough ? Math.sign(p) : 0;
  if (canceled || total < 2) goal = 0;
  let velocity = clamp((v * 1000) / span, -3, 3);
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
