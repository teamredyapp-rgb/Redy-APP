/**
 * The Train tab's workouts as a stack of cards: the one you would start in
 * front, the edges of the next two behind it. Swipe left and the front card
 * leaves while the next one comes forward; swipe right and the last one comes
 * back. The list loops, and a tap on a pill jumps straight to its card.
 *
 * How it works:
 *   - One number, `p`, drives everything: 0 at rest, +1 a whole step to the next
 *     workout, -1 to the previous. The finger sets it during a swipe and a
 *     spring finishes the move. deckMotion.ts turns it into card positions.
 *   - Five card views exist and are never re-ordered: when a step finishes,
 *     `first` (which view is in front) moves on by one on the UI thread in the
 *     same frame that `p` goes back to 0, so nothing jumps. React hears about it
 *     a moment later and only has to give the hidden cards their new workouts.
 *   - The selected workout only changes when a step finishes.
 */

import { memo, useCallback, useEffect, useImperativeHandle, useMemo, useReducer, useState, type Ref } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedReaction, useAnimatedStyle, useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { Big } from '@/components/ui/figures';
import {
  CARD_EDGE, CARD_FADE, CARD_FILL, CARD_GLOSS, CARD_PAD, CardActions, CardBody, CardChip, CardWords, CUT_AT_TOP, planLine,
} from '@/components/WorkoutCard';
import { previewMotionMode } from '@/lib/devShortcuts';
import type { Plan } from '@/lib/plans';
import { haptic, makeStyles } from '@/theme';
import {
  cardPose, dragProgress, filterVelocity, FRONT, mod, NEARLY_DONE, nowMs, releaseTarget, slotAt, spanOf, SPRING_W, SPRING_W_REDUCED,
  springStep, VELOCITY_STALE_MS, VIEWS, type DeckSize, type Pose,
} from './deckMotion';

/** The stack stops growing past this width (tablets, a wide browser window). */
const MAX_WIDTH = 460;
const RADIUS = 30;
/** Where the picture ends on a deck card, as a share of its height. */
const ART_END = 0.7175;
/** How far the picture slides right and down on a card that only shows its edge. */
const PEEK_SHIFT = { x: 52, y: 52 };
/** The frame clock is switched off after this long with nothing moving. */
const IDLE_MS = 1200;

export interface DeckHandlers {
  onStart: (plan: Plan) => void;
  onOpen: (plan: Plan) => void;
  onEdit: (plan: Plan) => void;
  onInvite: () => void;
}

// ─── One card ──────────────────────────────────────────────────────────────────

const DeckCard = memo(function DeckCard({
  view, first, p, size, total, reduced, plan, chip, active, position, onStep, onStart, onOpen, onEdit, onInvite,
}: DeckHandlers & {
  /** Which of the card views this is. Never changes. */
  view: number;
  first: SharedValue<number>;
  p: SharedValue<number>;
  size: DeckSize;
  total: number;
  reduced: boolean;
  plan: Plan;
  chip: string | null;
  /** The front card: the only one that can be touched. */
  active: boolean;
  /** For a screen reader, for example "2 of 6". */
  position: string;
  /** Screen-reader previous (-1) and next (+1). */
  onStep: (direction: number) => void;
}) {
  const s = useStyles();
  const width = size.width - FRONT.left - FRONT.right;
  const pose = useDerivedValue<Pose>(() => cardPose(mod(view - first.get(), VIEWS), p.get(), size, total, reduced));
  /** `active` as the UI thread sees it: in front, with the deck at rest. */
  const isFront = useDerivedValue(() => mod(view - first.get(), VIEWS) === 0 && p.get() === 0);
  const whenFront = (run: () => void) => () => { if (isFront.get()) run(); };

  const cardStyle = useAnimatedStyle(() => {
    const q = pose.get();
    return {
      opacity: q.opacity,
      zIndex: q.z,
      transform: [{ translateX: q.x }, { translateY: q.y }, { rotate: `${q.angle}deg` }, { scale: q.scale }],
    };
  });
  const shiftY = CUT_AT_TOP.includes(plan.look.view) ? 0 : PEEK_SHIFT.y;
  const artStyle = useAnimatedStyle(() => {
    const away = 1 - pose.get().front;
    return { transform: [{ translateX: PEEK_SHIFT.x * away }, { translateY: shiftY * away }] };
  });
  const lightStyle = useAnimatedStyle(() => ({ opacity: pose.get().front }));
  const shadeStyle = useAnimatedStyle(() => ({ opacity: 1 - pose.get().front }));
  const contentStyle = useAnimatedStyle(() => ({ opacity: pose.get().content }));
  const spineStyle = useAnimatedStyle(() => ({ opacity: pose.get().spine }));

  return (
    <Animated.View
      testID={active ? 'deck-front' : undefined}
      pointerEvents={active ? 'box-none' : 'none'}
      style={[s.card, { left: FRONT.left, width, height: size.height }, cardStyle]}
    >
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.art]}>
        <Animated.View style={[StyleSheet.absoluteFill, artStyle]}>
          <CardBody look={plan.look} title={plan.name} width={width} height={size.height} end={ART_END} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundImage: CARD_FADE }, lightStyle]} />
        <Animated.View style={[StyleSheet.absoluteFill, s.glass, lightStyle]} />
        <Animated.View style={[StyleSheet.absoluteFill, s.shade, shadeStyle]} />
      </View>

      <Animated.View pointerEvents="none" style={[s.spine, { width: size.height }, spineStyle]}>
        <Big size={24} black numberOfLines={1} maxFontSizeMultiplier={1}>{plan.name}</Big>
      </Animated.View>

      {/* Everything you read and touch. Hidden on the cards behind so no text shows through the front one. */}
      <Animated.View
        pointerEvents={active ? 'box-none' : 'none'}
        accessibilityElementsHidden={!active}
        importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
        aria-hidden={!active}
        style={[StyleSheet.absoluteFill, contentStyle]}
      >
        <Pressable
          onPress={whenFront(() => onOpen(plan))}
          accessibilityRole="button"
          accessibilityLabel={`Open ${plan.name}. ${planLine(plan)} Card ${position}`}
          accessibilityHint="Shows the lifts. Swipe up or down for another workout."
          accessibilityActions={[{ name: 'increment', label: 'Next workout' }, { name: 'decrement', label: 'Previous workout' }]}
          onAccessibilityAction={e => {
            if (e.nativeEvent.actionName === 'increment') onStep(1);
            if (e.nativeEvent.actionName === 'decrement') onStep(-1);
          }}
          style={s.open}
        >
          <View style={s.chip}>{!!chip && <CardChip>{chip}</CardChip>}</View>
          <View><CardWords title={plan.name} line={planLine(plan)} plan={plan} width={width - CARD_PAD * 2} /></View>
        </Pressable>
        <CardActions
          left={{ icon: 'create-outline', label: 'Edit', onPress: whenFront(() => onEdit(plan)), accessibilityLabel: `Edit ${plan.name}` }}
          main={{ label: 'Start', onPress: whenFront(() => onStart(plan)), accessibilityLabel: `Start ${plan.name}` }}
          onInvite={whenFront(onInvite)}
          style={s.actions}
        />
      </Animated.View>
    </Animated.View>
  );
});

// ─── The deck ──────────────────────────────────────────────────────────────────

export interface DeckRef {
  /** Moves to a card, the way a swipe would. */
  jumpTo: (id: string) => void;
  /** Puts a card in front at once. */
  show: (id: string) => void;
}

interface DeckState {
  /** Which card view is in front. React's copy; the UI thread's is `first`. */
  front: number;
  /** The workout in front, or null for the first. */
  id: string | null;
  /** A pill was tapped: the card coming in from this side is that workout, not the neighbour. */
  detour: { side: number; id: string } | null;
  /** A pill tapped while the deck was still moving, answered when it stops. */
  queued: string | null;
  /** Counts the moves that have ended, back where they started or not. */
  moves: number;
}

/** `landed` is -1 or 1 for a step, 0 for a card that went back to its place. */
type DeckEvent = { landed: number } | { detour: { side: number; id: string } } | { queued: string } | { show: string };

export function WorkoutDeck({ plans, nextId, onActive, ref, ...handlers }: DeckHandlers & {
  plans: readonly Plan[];
  /** The workout that is up next. */
  nextId: string;
  /** Told which card is in front each time it changes. */
  onActive: (id: string) => void;
  ref?: Ref<DeckRef>;
}) {
  const s = useStyles();
  const { width: windowWidth } = useWindowDimensions();
  const [laidOut, setLaidOut] = useState<DeckSize>({ width: 0, height: 0 });
  const width = Math.min(laidOut.width || windowWidth, MAX_WIDTH);
  const size = useMemo<DeckSize>(() => ({ width, height: laidOut.height }), [width, laidOut.height]);
  const system = useReducedMotion();
  const mode = previewMotionMode();
  const reduced = mode === 'system' ? system : mode === 'reduce';
  const w = reduced ? SPRING_W_REDUCED : SPRING_W;
  const total = plans.length;
  const span = spanOf(size);

  // Follows the workout, not its place in the list: the list changes when saved workouts load
  const placeOf = (id: string | null) => Math.max(0, plans.findIndex(x => x.id === id));
  const [{ front, id: activeId, detour, queued, moves }, send] = useReducer((d: DeckState, e: DeckEvent): DeckState => {
    if ('detour' in e) return { ...d, detour: e.detour, queued: null };
    if ('queued' in e) return { ...d, queued: e.queued };
    if ('show' in e) return { ...d, id: e.show, detour: null };
    const id = d.detour?.side === e.landed ? d.detour.id : plans[mod(placeOf(d.id) + e.landed, total)]?.id ?? null;
    return { front: mod(d.front + e.landed, VIEWS), id, detour: null, queued: d.queued === id ? null : d.queued, moves: d.moves + 1 };
  }, { front: 0, id: null, detour: null, queued: null, moves: 0 });
  const index = placeOf(activeId);

  const p = useSharedValue(0);
  const first = useSharedValue(0);
  const velocity = useSharedValue(0);
  const goal = useSharedValue(0);
  const springing = useSharedValue(false);
  const dragging = useSharedValue(false);
  const idleMs = useSharedValue(0);
  const downX = useSharedValue(0);
  const startP = useSharedValue(0);
  const travel = useSharedValue(0);
  const fingerV = useSharedValue(0);
  const lastX = useSharedValue(0);
  const lastT = useSharedValue(0);

  const planAt = (slot: number): Plan => {
    const neighbour = plans[mod(index + slot, total)];
    return detour && detour.side === slot ? plans.find(x => x.id === detour.id) ?? neighbour : neighbour;
  };

  // ── Finishing a step ─────────────────────────────────────────────────────────
  const committed = useCallback((direction: number) => {
    send({ landed: direction });
    if (direction !== 0) haptic('select');
  }, []);

  const commit = useCallback((direction: number) => {
    'worklet';
    // Both in one frame: the pile the step ended on is the resting pile of the new selection
    first.set(mod(first.get() + direction, VIEWS));
    p.set(0);
    velocity.set(0);
    goal.set(0);
    springing.set(false);
    scheduleOnRN(committed, direction);
  }, [committed, first, goal, p, springing, velocity]);

  // ── The spring ───────────────────────────────────────────────────────────────
  // The frame clock only runs while something can move: a touch or a tap wakes
  // it, and it is switched off again after a moment with nothing moving.
  const onFrame = useCallback((frame: { timeSincePreviousFrame: number | null }) => {
    'worklet';
    const ms = frame.timeSincePreviousFrame ?? 1000 / 60;
    if (!springing.get()) {
      if (dragging.get()) { idleMs.set(0); return; }
      idleMs.set(idleMs.get() + ms);
      return;
    }
    idleMs.set(0);
    const to = goal.get();
    const next = springStep(p.get(), velocity.get(), to, ms / 1000, w);
    if (!next.done) {
      p.set(next.p);
      velocity.set(next.velocity);
    } else if (to !== 0) {
      commit(to);
    } else {
      p.set(0);
      velocity.set(0);
      springing.set(false);
      scheduleOnRN(committed, 0);
    }
  }, [commit, committed, dragging, goal, idleMs, p, springing, velocity, w]);

  const clock = useFrameCallback(onFrame, false);
  const wake = useCallback(() => clock.setActive(true), [clock]);
  const sleep = useCallback(() => clock.setActive(false), [clock]);
  useAnimatedReaction(
    () => idleMs.get() > IDLE_MS,
    (idle, wasIdle) => { if (idle && !wasIdle) scheduleOnRN(sleep); },
  );

  /** Send the deck to the next (+1) or previous (-1) workout, as a tap on a card's edge does. */
  const stepTo = useCallback((direction: number) => {
    'worklet';
    idleMs.set(0);
    if (total < 2 || dragging.get()) return;
    if (springing.get()) {
      const to = goal.get();
      if (to === -direction) { goal.set(0); return; } // tapped the other way: go back
      if (to === direction) {
        if (Math.abs(p.get()) <= NEARLY_DONE) return; // already on its way
        commit(to); // nearly there: finish it, then take another step
      }
    }
    goal.set(direction);
    springing.set(true);
    scheduleOnRN(wake);
  }, [commit, total, dragging, goal, idleMs, p, springing, wake]);

  const step = useCallback((direction: number) => scheduleOnUI(stepTo, direction), [stepTo]);

  const jumpTo = useCallback((id: string) => {
    const to = plans.findIndex(x => x.id === id);
    if (to < 0 || to === index) return;
    if (springing.get() || dragging.get()) { send({ queued: id }); return; }
    const side = to > index ? 1 : -1;
    send({ detour: { side, id } });
    step(side);
  }, [dragging, index, plans, springing, step]);
  useImperativeHandle(ref, () => ({ jumpTo, show: id => send({ show: id }) }), [jumpTo]);

  const shown = plans[index]?.id;
  useEffect(() => { if (shown) onActive(shown); }, [shown, onActive]);
  // A pill tapped mid-move: tried again each time a move ends
  useEffect(() => { if (queued) jumpTo(queued); }, [moves, queued, jumpTo]);

  // ── The swipe ────────────────────────────────────────────────────────────────
  const swipe = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .maxPointers(1)
    .onBegin((e) => {
      downX.set(e.absoluteX);
      fingerV.set(0);
      lastX.set(e.absoluteX);
      lastT.set(nowMs());
      idleMs.set(0);
      scheduleOnRN(wake);
    })
    .onTouchesMove((e) => {
      // Finger speed from every raw sample since touch-down, including the ones before the swipe is recognised
      const touch = e.allTouches[0];
      if (!touch) return;
      const now = nowMs();
      const gap = now - lastT.get();
      const dx = touch.absoluteX - lastX.get();
      if (dx !== 0 && gap > 0) {
        fingerV.set(filterVelocity(fingerV.get(), -dx / gap, gap)); // left is towards next
        lastX.set(touch.absoluteX);
        lastT.set(now);
      }
    })
    .onStart(() => {
      // Take over from a spring that is still running
      if (springing.get() && goal.get() !== 0 && Math.abs(p.get()) > NEARLY_DONE) commit(goal.get());
      springing.set(false);
      dragging.set(true);
      startP.set(p.get());
      travel.set(0);
    })
    .onUpdate((e) => {
      if (!dragging.get()) return;
      const moved = e.absoluteX - downX.get();
      p.set(dragProgress(startP.get(), moved, span, total));
      travel.set(Math.max(travel.get(), Math.abs(moved)));
    })
    .onFinalize((_e, success) => {
      if (!dragging.get()) return;
      dragging.set(false);
      const stale = nowMs() - lastT.get() > VELOCITY_STALE_MS;
      const to = releaseTarget(p.get(), stale ? 0 : fingerV.get(), travel.get(), !success, span, total);
      goal.set(to.goal);
      velocity.set(to.velocity);
      idleMs.set(0);
      springing.set(true);
      scheduleOnRN(wake);
    });

  if (total === 0) return null;

  return (
    <GestureDetector gesture={swipe}>
      <View
        collapsable={false}
        onLayout={e => { const box = e.nativeEvent.layout; setLaidOut({ width: box.width, height: box.height }); }}
        style={s.deck}
      >
        {size.height > 0 && (
          <View pointerEvents="box-none" style={{ width: size.width, height: size.height }}>
            {Array.from({ length: VIEWS }, (_, view) => {
              const slot = slotAt(mod(view - front, VIEWS));
              const plan = planAt(slot);
              return (
                <DeckCard
                  key={view}
                  view={view}
                  first={first}
                  p={p}
                  size={size}
                  total={total}
                  reduced={reduced}
                  plan={plan}
                  chip={plan.id === nextId ? 'Up next' : plan.source.kind === 'kit' ? 'Starter kit' : null}
                  active={slot === 0}
                  position={`${index + 1} of ${total}`}
                  onStep={step}
                  {...handlers}
                />
              );
            })}
            {/* The edge of the cards behind: tap it to bring the next one forward */}
            {total > 1 && (
              <Pressable
                onPress={() => step(1)}
                accessibilityRole="button"
                accessibilityLabel="Next workout"
                style={[s.edge, { width: FRONT.right }]}
              />
            )}
          </View>
        )}
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles(() => ({
  deck: { flex: 1, alignItems: 'center' },
  card: {
    position: 'absolute', top: 0, borderRadius: RADIUS, backgroundColor: CARD_FILL,
    boxShadow: '0px 24px 40px -18px rgba(0,0,0,0.9)',
  },
  art: { borderRadius: RADIUS, overflow: 'hidden', backgroundColor: '#000000' },
  glass: { borderRadius: RADIUS, backgroundImage: CARD_GLOSS, boxShadow: CARD_EDGE },
  // A card behind: dimmed, darker towards its edge, with a line of its own
  shade: {
    borderRadius: RADIUS, backgroundColor: 'rgba(0,0,0,0.38)',
    backgroundImage: 'linear-gradient(90deg, rgba(0,0,0,0) 70%, rgba(0,0,0,0.75) 100%)',
    boxShadow: 'inset 0px 0px 0px 1px rgba(255,255,255,0.18)',
  },
  // Turned about its own left end, so the name starts at the top of the edge and reads downwards
  spine: { position: 'absolute', left: '100%', top: 24, marginLeft: -6, transformOrigin: 'left top', transform: [{ rotate: '90deg' }] },
  open: { flex: 1, justifyContent: 'space-between', alignItems: 'stretch', paddingTop: 14, paddingHorizontal: CARD_PAD },
  chip: { flexDirection: 'row', marginLeft: 14 - CARD_PAD },
  actions: { paddingHorizontal: CARD_PAD, paddingBottom: CARD_PAD },
  edge: { position: 'absolute', right: 0, top: 18, bottom: 18, zIndex: 20 },
}));
