/**
 * The Train tab's workouts as a hand of cards: the active workout upright in
 * front, up to two more fanned out on each side. Swipe (or tap a card's edge)
 * and the next workout springs into the centre from underneath; the list loops.
 *
 * How it works:
 *   - One number, `p`, drives everything: 0 at rest, +1 a whole step to the next
 *     workout, -1 to the previous. The finger sets it during a swipe and a
 *     spring finishes the move. deckMotion.ts turns it into card positions.
 *   - At most five card views exist. They are never re-ordered: when a step
 *     finishes, `first` (which view is in front) moves on by one on the UI
 *     thread in the same frame that `p` goes back to 0, so nothing jumps. React
 *     hears about it a moment later and only has to give the one hidden card,
 *     which went round the back, its new workout.
 *   - The selected workout only changes when a step finishes.
 */

import { useCallback, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  useAnimatedReaction,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { previewMotionMode } from '@/lib/devShortcuts';
import { haptic, layout, makeStyles, minHit, space } from '@/theme';
import {
  CARD,
  DECK_HEIGHT,
  NEARLY_DONE,
  REF_WIDTH,
  SPRING_W,
  SPRING_W_REDUCED,
  VELOCITY_STALE_MS,
  cardCount,
  cardPose,
  dragProgress,
  filterVelocity,
  mod,
  nowMs,
  releaseTarget,
  slotAt,
  springStep,
} from './deckMotion';
import { CARD_PAD, RoutineCard, TRACK_HEIGHT, type DeckRoutine } from './RoutineCard';

export type { DeckRoutine } from './RoutineCard';

/** The fan stops growing past this width (tablets, a wide browser window). */
const MAX_DECK_WIDTH = 460;
/** The frame clock is switched off after this long with nothing moving. */
const IDLE_MS = 1200;

// ─── One card slot ─────────────────────────────────────────────────────────────

function DeckCard({
  view, count, first, p, reduced, ...card
}: {
  /** Which of the card views this is (0 to count - 1). Never changes. */
  view: number;
  count: number;
  first: SharedValue<number>;
  p: SharedValue<number>;
  reduced: boolean;
} & Omit<React.ComponentProps<typeof RoutineCard>, 'pose' | 'isFront'>) {
  const pose = useDerivedValue(() => cardPose(mod(view - first.get(), count), count, p.get(), reduced));
  const isFront = useDerivedValue(() => mod(view - first.get(), count) === 0 && p.get() === 0);
  return <RoutineCard pose={pose} isFront={isFront} {...card} />;
}

// ─── The deck ──────────────────────────────────────────────────────────────────

function Deck({
  routines, index, count, reduced, onStep,
}: {
  routines: DeckRoutine[];
  index: number;
  /** Card views on screen. The deck is re-created when this changes. */
  count: number;
  reduced: boolean;
  onStep: (direction: number) => void;
}) {
  const s = useStyles();
  const { width: windowWidth } = useWindowDimensions();
  const [laidOut, setLaidOut] = useState(0);
  const fullWidth = laidOut || windowWidth;
  const deckWidth = Math.min(fullWidth, MAX_DECK_WIDTH);
  const scale = deckWidth / REF_WIDTH;
  const cardW = CARD.width * scale;
  const cardH = CARD.height * scale;
  const deckH = DECK_HEIGHT * scale;
  const cardLeft = (fullWidth - cardW) / 2;
  const cardTop = (deckH - cardH) / 2;
  const w = reduced ? SPRING_W_REDUCED : SPRING_W;

  /** Which card view is in front. React's copy; the UI thread's is `first`. */
  const [front, setFront] = useState(0);

  const p = useSharedValue(0);
  const first = useSharedValue(0);
  const velocity = useSharedValue(0);
  const goal = useSharedValue(0);
  const springing = useSharedValue(false);
  const dragging = useSharedValue(false);
  const idleMs = useSharedValue(0);
  const downX = useSharedValue(0);
  const fromSlider = useSharedValue(false);
  const startP = useSharedValue(0);
  const travel = useSharedValue(0);
  const fingerV = useSharedValue(0);
  const lastX = useSharedValue(0);
  const lastT = useSharedValue(0);

  // ── Finishing a step ─────────────────────────────────────────────────────────
  const committed = useCallback((direction: number) => {
    setFront(f => mod(f + direction, count));
    onStep(direction);
    haptic('select');
  }, [count, onStep]);

  const commit = useCallback((direction: number) => {
    'worklet';
    // Both in one frame: the fan the step ended on is the resting fan of the new selection
    first.set(mod(first.get() + direction, count));
    p.set(0);
    velocity.set(0);
    goal.set(0);
    springing.set(false);
    scheduleOnRN(committed, direction);
  }, [committed, count, first, goal, p, springing, velocity]);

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
    }
  }, [commit, dragging, goal, idleMs, p, springing, velocity, w]);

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
    if (count < 2 || dragging.get()) return;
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
  }, [commit, count, dragging, goal, idleMs, p, springing, wake]);

  const step = useCallback((direction: number) => scheduleOnUI(stepTo, direction), [stepTo]);

  // ── The swipe ────────────────────────────────────────────────────────────────
  // The deck never swipes from a touch that starts on the slider's track
  const track = {
    left: cardLeft + CARD_PAD,
    right: cardLeft + cardW - CARD_PAD,
    top: cardTop + cardH - CARD_PAD - TRACK_HEIGHT,
    bottom: cardTop + cardH - CARD_PAD,
  };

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
      fromSlider.set(e.x >= track.left && e.x <= track.right && e.y >= track.top && e.y <= track.bottom);
      scheduleOnRN(wake);
    })
    .onTouchesMove((e) => {
      // Finger speed from every raw sample since touch-down, including the ones before the swipe is recognised
      const touch = e.allTouches[0];
      if (!touch) return;
      const now = nowMs();
      const gap = now - lastT.get();
      const dx = (touch.absoluteX - lastX.get()) / scale;
      if (dx !== 0 && gap > 0) {
        fingerV.set(filterVelocity(fingerV.get(), -dx / gap, gap)); // left is towards next
        lastX.set(touch.absoluteX);
        lastT.set(now);
      }
    })
    .onStart(() => {
      if (fromSlider.get()) return;
      // Take over from a spring that is still running
      if (springing.get() && goal.get() !== 0 && Math.abs(p.get()) > NEARLY_DONE) commit(goal.get());
      springing.set(false);
      dragging.set(true);
      startP.set(p.get());
      travel.set(0);
    })
    .onUpdate((e) => {
      if (!dragging.get()) return;
      // Finger movement since touch-down, in reference points
      const moved = (e.absoluteX - downX.get()) / scale;
      p.set(dragProgress(startP.get(), moved, count));
      travel.set(Math.max(travel.get(), Math.abs(moved)));
    })
    .onFinalize((_e, success) => {
      if (!dragging.get()) return;
      dragging.set(false);
      const stale = nowMs() - lastT.get() > VELOCITY_STALE_MS;
      const to = releaseTarget(p.get(), stale ? 0 : fingerV.get(), travel.get(), !success, count);
      goal.set(to.goal);
      velocity.set(to.velocity);
      idleMs.set(0);
      springing.set(true);
      scheduleOnRN(wake);
    });

  // ── Draw ─────────────────────────────────────────────────────────────────────
  const total = routines.length;
  const position = `${index + 1} of ${total}`;
  const edge = { top: cardTop + space.md, height: cardH - space.md * 2, width: Math.max(minHit, cardLeft - 2) };

  return (
    <GestureDetector gesture={swipe}>
      <View
        collapsable={false}
        onLayout={e => setLaidOut(e.nativeEvent.layout.width)}
        style={[s.deck, { height: deckH }]}
      >
        {Array.from({ length: count }, (_, view) => {
          const place = mod(view - front, count);
          const routine = routines[mod(index + slotAt(place, count), total)];
          return (
            <DeckCard
              key={view}
              view={view}
              count={count}
              first={first}
              p={p}
              reduced={reduced}
              routine={routine}
              scale={scale}
              left={cardLeft}
              top={cardTop}
              width={cardW}
              height={cardH}
              radius={CARD.radius * scale}
              active={place === 0}
              position={position}
              onStep={step}
            />
          );
        })}

        {/* The corners of the cards behind: tap one to bring that workout forward */}
        {count >= 3 && (
          <Pressable
            onPress={() => step(-1)}
            accessibilityRole="button"
            accessibilityLabel="Previous workout"
            style={[s.edge, edge, { left: 0 }]}
          />
        )}
        {count >= 2 && (
          <Pressable
            onPress={() => step(1)}
            accessibilityRole="button"
            accessibilityLabel="Next workout"
            style={[s.edge, edge, { right: 0 }]}
          />
        )}
      </View>
    </GestureDetector>
  );
}

// ─── Deck with its page marks ──────────────────────────────────────────────────

export function RoutineDeck({ routines }: { routines: DeckRoutine[] }) {
  const s = useStyles();
  const system = useReducedMotion();
  const mode = previewMotionMode();
  const reduced = mode === 'system' ? system : mode === 'reduce';
  const [activeId, setActiveId] = useState<string | null>(null);

  const total = routines.length;
  // Follow the workout, not its place in the list: the list changes when saved workouts load
  const found = routines.findIndex(r => r.id === activeId);
  const index = found < 0 ? 0 : found;
  const count = cardCount(total);

  const onStep = useCallback((direction: number) => {
    setActiveId((current) => {
      const at = Math.max(0, routines.findIndex(r => r.id === current));
      return routines[mod(at + direction, routines.length)]?.id ?? null;
    });
  }, [routines]);

  if (total === 0) return null;

  return (
    <View>
      {total > 1 && (
        <View style={s.marks} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {routines.map((r, i) => <View key={r.id} testID={i === index ? 'deck-mark-on' : undefined} style={[s.mark, i === index && s.markOn]} />)}
        </View>
      )}
      <Deck key={count} routines={routines} index={index} count={count} reduced={reduced} onStep={onStep} />
    </View>
  );
}

const useStyles = makeStyles(c => ({
  // Edge to edge: the far cards run off the sides of the screen
  deck: { marginHorizontal: -layout.screenPad },
  edge: { position: 'absolute', zIndex: 20 },
  marks: { flexDirection: 'row', gap: space.xs, height: 4, marginBottom: space.sm },
  mark: { flex: 1, maxWidth: 56, borderRadius: 2, backgroundColor: c.meterOff },
  markOn: { backgroundColor: c.meterOn },
}));
