/**
 * One card of the Train tab's workout deck: a graphite glass surface with a
 * soft diagonal reflection, the workout's name, size and exercises, and the
 * lime "Slide to start" control. The deck (RoutineDeck.tsx) moves the card;
 * this file only draws it.
 */

import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useId, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { Txt } from '@/components/ui';
import { useGlass } from '@/components/ui/Glass';
import { makeStyles, space, spring, useTheme } from '@/theme';
import type { Pose } from './deckMotion';

/** Space between the card's edge and its contents. The deck uses it to find the slider. */
export const CARD_PAD = 20;
/** Height of the "Slide to start" track. */
export const TRACK_HEIGHT = 60;

const HANDLE_WIDTH = 84;
const HANDLE_INSET = 4;
/** Let go past this share of the track and the workout starts. */
const START_AT = 0.8;
/** How long the handle waits at the end before it goes back. */
const RESET_MS = 600;
/** The blur behind the front card, about 18 points. expo-blur counts differently on web. */
const BLUR = Platform.OS === 'web' ? 90 : 28;

export interface DeckRoutine {
  /** Stable id: the kit's or the saved workout's own id. */
  id: string;
  /** "Free kit" or "My workout". */
  kind: string;
  title: string;
  /** For example "6 exercises · 50 min". */
  meta: string;
  exercises: { key: string; name: string }[];
  onStart: () => void;
  /** Opens the full preview sheet. */
  onOpen: () => void;
}

const LOOK = {
  dark: {
    tint: 'rgba(34,35,38,0.80)', solid: '#1B1C1F', dim: '#000000',
    rim: 'rgba(255,255,255,0.12)', rimTop: 'rgba(255,255,255,0.34)',
    sheen: 0.1, track: 'rgba(0,0,0,0.46)', trackRim: 'rgba(255,255,255,0.08)',
    shadow: '0px 14px 30px rgba(0,0,0,0.5)', glow: 0.2, rearDim: 0.14,
  },
  light: {
    tint: 'rgba(255,255,255,0.80)', solid: '#FFFFFF', dim: '#8A8A84',
    rim: 'rgba(10,10,10,0.10)', rimTop: 'rgba(255,255,255,0.95)',
    sheen: 0.55, track: 'rgba(10,10,10,0.08)', trackRim: 'rgba(10,10,10,0.10)',
    shadow: '0px 14px 30px rgba(0,0,0,0.16)', glow: 0.34, rearDim: 0.1,
  },
} as const;

// ─── Slide to start ────────────────────────────────────────────────────────────

/**
 * Drag the lime handle to the right to start the workout. The handle takes the
 * touch as soon as it moves sideways, so the deck never swipes from here.
 * A screen reader starts it with a double tap.
 */
function SlideToStart({ title, onStart, isFront }: { title: string; onStart: () => void; isFront: SharedValue<boolean> }) {
  const { c, scheme } = useTheme();
  const s = useStyles();
  const look = LOOK[scheme];
  const [width, setWidth] = useState(0);
  const max = Math.max(0, width - HANDLE_WIDTH - HANDLE_INSET * 2);
  const x = useSharedValue(0);
  const fired = useSharedValue(false);

  const slide = Gesture.Pan()
    .activeOffsetX([-4, 4])
    .failOffsetY([-8, 8])
    .maxPointers(1)
    .onUpdate((e) => {
      if (fired.get() || !isFront.get()) return;
      x.set(Math.min(max, Math.max(0, e.translationX)));
    })
    .onEnd((e) => {
      if (fired.get()) return;
      const far = x.get() >= max * START_AT;
      const flung = e.velocityX > 900 && x.get() > max * 0.35;
      if (max > 0 && isFront.get() && (far || flung)) {
        fired.set(true);
        // To the end, then back to the left once the workout screen has covered it
        // (or the "replace the workout in progress?" prompt was dismissed)
        x.set(withSequence(
          withSpring(max, spring.snappy),
          withDelay(RESET_MS, withSpring(0, spring.smooth, () => { 'worklet'; fired.set(false); })),
        ));
        scheduleOnRN(onStart);
      } else {
        x.set(withSpring(0, spring.smooth));
      }
    })
    .onFinalize((_e, success) => {
      if (!success && !fired.get()) x.set(withSpring(0, spring.smooth));
    });

  const handleStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  // Lime that follows the handle, only once it has started to move
  const fillStyle = useAnimatedStyle(() => ({
    width: x.get() + HANDLE_WIDTH + HANDLE_INSET * 2,
    opacity: 0.18 * Math.min(1, x.get() / 24),
  }));
  const hintStyle = useAnimatedStyle(() => ({ opacity: max > 0 ? Math.max(0, 1 - (x.get() / max) * 1.8) : 1 }));

  return (
    <GestureDetector gesture={slide}>
      <View
        collapsable={false}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        testID="deck-slider"
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Start ${title}`}
        accessibilityHint="Slide the handle to the right to start"
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={e => { if (e.nativeEvent.actionName === 'activate' && isFront.get()) onStart(); }}
        style={[s.track, { backgroundColor: look.track, borderColor: look.trackRim }]}
      >
        <Animated.View style={[s.fill, { backgroundColor: c.accent }, fillStyle]} />
        <Animated.View style={[s.hint, hintStyle]}>
          <Txt variant="sub" tone="muted">Slide to start</Txt>
        </Animated.View>
        <Animated.View
          style={[s.handle, { backgroundColor: c.accent, borderColor: c.accentBorder, boxShadow: `0px 0px 22px rgba(198,255,61,${look.glow})` }, handleStyle]}
        >
          <Ionicons name="chevron-forward" size={22} color={c.onAccent} style={s.chevron} />
          <Ionicons name="chevron-forward" size={22} color={c.onAccent} style={s.chevron} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

// ─── Card ──────────────────────────────────────────────────────────────────────

export function RoutineCard({
  routine, pose, isFront, scale, left, top, width, height, radius, active, position, onStep,
}: {
  routine: DeckRoutine;
  /** Where the deck wants this card right now, in reference points. */
  pose: SharedValue<Pose>;
  /** `active` as the UI thread sees it: in front, with the deck at rest. */
  isFront: SharedValue<boolean>;
  /** Deck width / 393. */
  scale: number;
  /** Where the card rests inside the deck: its centred, upright place. */
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
  /** The front card: the only one whose contents can be touched. */
  active: boolean;
  /** For a screen reader, for example "2 of 6". */
  position: string;
  /** Screen-reader previous (-1) and next (+1). */
  onStep: (direction: number) => void;
}) {
  const { c, scheme } = useTheme();
  const s = useStyles();
  const glassOn = useGlass();
  const look = LOOK[scheme];
  const [listHeight, setListHeight] = useState(0);
  const [listContent, setListContent] = useState(0);
  // Gradient ids are global on web, so every card needs its own
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const cardStyle = useAnimatedStyle(() => {
    const q = pose.get();
    return {
      opacity: q.opacity,
      zIndex: q.z,
      transform: [
        { translateX: q.x * scale },
        { translateY: q.y * scale },
        { rotate: `${q.angle}deg` },
        { scale: q.scale },
      ],
    };
  });
  const contentStyle = useAnimatedStyle(() => ({ opacity: pose.get().content }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: look.rearDim * (1 - pose.get().content) }));
  const sheenStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -0.42 * pose.get().x * scale }] }));

  const sheenWidth = width * 1.9;

  return (
    <Animated.View
      testID={`deck-card-${routine.id}`}
      pointerEvents={active ? 'box-none' : 'none'}
      style={[s.card, { left, top, width, height, borderRadius: radius, boxShadow: look.shadow }, cardStyle]}
    >
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
        {glassOn && active && (
          <BlurView tint={scheme === 'dark' ? 'dark' : 'light'} intensity={BLUR} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />
        )}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: glassOn ? look.tint : look.solid }]} />
        <Animated.View style={[s.sheen, { width: sheenWidth, left: (width - sheenWidth) / 2 }, sheenStyle]}>
          <Svg width={sheenWidth} height={height}>
            <Defs>
              <LinearGradient id={`sheen${uid}`} x1="0.2" y1="0" x2="0.8" y2="1">
                <Stop offset="0" stopColor="#fff" stopOpacity={0} />
                <Stop offset="0.36" stopColor="#fff" stopOpacity={0} />
                <Stop offset="0.5" stopColor="#fff" stopOpacity={look.sheen} />
                <Stop offset="0.62" stopColor="#fff" stopOpacity={0} />
                <Stop offset="1" stopColor="#fff" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect width={sheenWidth} height={height} fill={`url(#sheen${uid})`} />
          </Svg>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: look.dim }, dimStyle]} />
        <View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1, borderColor: look.rim, borderTopColor: look.rimTop }]} />
      </View>

      {/* Everything you read and touch. Hidden on the cards behind so no text shows through the front one. */}
      <Animated.View
        pointerEvents={active ? 'box-none' : 'none'}
        accessibilityElementsHidden={!active}
        importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
        testID={`deck-content-${routine.id}`}
        style={[s.content, { borderRadius: radius }, contentStyle]}
      >
        {/* Lime light reflected up from the start control */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
          <Svg width={width} height={height}>
            <Defs>
              <RadialGradient id={`glow${uid}`}>
                <Stop offset="0" stopColor={c.accent} stopOpacity={look.glow} />
                <Stop offset="1" stopColor={c.accent} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x={-0.35 * width} y={height - 150} width={1.1 * width} height={230} fill={`url(#glow${uid})`} />
          </Svg>
        </View>

        <Pressable
          onPress={() => { if (isFront.get()) routine.onOpen(); }}
          accessibilityRole="adjustable"
          accessibilityLabel={`${routine.title}. ${routine.kind}, ${routine.meta}. Workout ${position}`}
          accessibilityHint="Opens the full exercise list. Swipe up or down for another workout."
          accessibilityActions={[
            { name: 'increment', label: 'Next workout' },
            { name: 'decrement', label: 'Previous workout' },
          ]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'increment') onStep(1);
            if (e.nativeEvent.actionName === 'decrement') onStep(-1);
          }}
        >
          <View style={s.metaRow}>
            <Txt variant="caption" tone="accent" numberOfLines={1}>{routine.kind}</Txt>
            <Txt variant="caption" tone="muted" numberOfLines={1} style={s.meta}>{routine.meta}</Txt>
          </View>
          <Txt variant="title" numberOfLines={2}>{routine.title}</Txt>
        </Pressable>

        {/* Scrolls only when the list is longer than the card, so a short list never traps the page's own scroll */}
        <ScrollView
          style={s.list}
          contentContainerStyle={s.listContent}
          onLayout={e => setListHeight(e.nativeEvent.layout.height)}
          onContentSizeChange={(_w, h) => setListContent(h)}
          scrollEnabled={listContent > listHeight + 1}
          bounces={false}
          overScrollMode="never"
          nestedScrollEnabled
          showsVerticalScrollIndicator
          indicatorStyle={scheme === 'dark' ? 'white' : 'black'}
        >
          {routine.exercises.length === 0 ? (
            <Txt variant="sub" tone="muted">No exercises saved in this workout yet. Add them as you go.</Txt>
          ) : routine.exercises.map((ex, i) => (
            <View key={ex.key} style={s.exercise}>
              <Txt variant="numSm" tone="muted" style={s.exerciseNo}>{i + 1}</Txt>
              <Txt variant="body" style={s.flex}>{ex.name}</Txt>
            </View>
          ))}
        </ScrollView>

        <SlideToStart title={routine.title} onStart={routine.onStart} isFront={isFront} />
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  card: { position: 'absolute' },
  sheen: { position: 'absolute', top: 0, bottom: 0 },
  content: { flex: 1, padding: CARD_PAD, paddingTop: CARD_PAD - 2, gap: space.md },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  meta: { flexShrink: 1 },
  list: { flex: 1 },
  listContent: { gap: 6, paddingBottom: space.xs },
  exercise: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  exerciseNo: { width: 22, lineHeight: 24 },
  track: {
    height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2, borderWidth: 1,
    justifyContent: 'center', overflow: 'hidden',
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: TRACK_HEIGHT / 2 },
  hint: { position: 'absolute', left: HANDLE_WIDTH + HANDLE_INSET, right: 0, alignItems: 'center' },
  handle: {
    position: 'absolute', left: HANDLE_INSET - 1, width: HANDLE_WIDTH, height: TRACK_HEIGHT - HANDLE_INSET * 2 - 2,
    borderRadius: TRACK_HEIGHT / 2, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
  },
  chevron: { marginHorizontal: -5 },
}));
