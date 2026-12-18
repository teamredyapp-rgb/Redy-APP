import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { Easing, StyleSheet, View } from 'react-native';
import Animated, { Easing as Ease, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { LogSheetsProvider, useLogSheets } from '@/components/log/LogSheets';
import { PressableScale, Txt, type IconName } from '@/components/ui';
import { glass, GlassFill } from '@/components/ui/Glass';
import { TAB_BAR_SIDE, useTabBarBottom } from '@/components/ui/useTabBarSpace';
import { font, haptic, layout, space, useTheme } from '@/theme';

// ─── Tabs ──────────────────────────────────────────────────────────────────────

const TABS: Record<string, { on: IconName; off: IconName; label: string }> = {
  index: { on: 'home', off: 'home-outline', label: 'Today' },
  train: { on: 'barbell', off: 'barbell-outline', label: 'Train' },
  food: { on: 'restaurant', off: 'restaurant-outline', label: 'Food' },
  progress: { on: 'stats-chart', off: 'stats-chart-outline', label: 'Progress' },
};

interface TabRoute { name: string; key: string }

/** What the navigator hands the tab bar (the parts used here). */
interface TabBarProps {
  state: { index: number; routes: TabRoute[] };
  emitter?: { emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented?: boolean } | undefined };
  navigateToTab: (key: string) => void;
}

/**
 * One tab. Selected differs in three ways: filled icon, accent colour and a
 * heavier label. The icon swells a little and settles when the tab becomes active, in step with the lens.
 */
function TabButton({ route, active, onPress }: { route: TabRoute; active: boolean; onPress: () => void }) {
  const { c, scheme } = useTheme();
  const cfg = TABS[route.name];
  const pop = useSharedValue(1);

  useEffect(() => {
    if (active) pop.set(withSequence(withTiming(1.14, { duration: 140 }), withDelay(100, withSpring(1, LENS_SETTLE))));
  }, [active, pop]);

  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  if (!cfg) return null;

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={cfg.label}
      style={{ flex: 1, height: layout.tabRow, alignItems: 'center', justifyContent: 'center', gap: 2 }}
    >
      <Animated.View style={iconStyle}>
        <Ionicons name={active ? cfg.on : cfg.off} size={22} color={active ? c.accentFg : INACTIVE[scheme]} />
      </Animated.View>
      <Txt
        variant="tab"
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        style={active ? { fontFamily: font.bold } : { color: INACTIVE[scheme] }}
      >
        {cfg.label}
      </Txt>
    </PressableScale>
  );
}

/** Inactive icons and labels sit a step brighter on glass, where the backdrop can be anything. */
const INACTIVE = { dark: '#C4C4BE', light: '#4A4A45' } as const;

/**
 * The lens springs. The leading edge moves first and the trailing edge follows,
 * so the lens stretches a little toward the new tab, then settles with one soft
 * bounce. Livelier than a plain slide, without wobbling.
 */
const LENS_LEAD = { duration: 360, dampingRatio: 0.78 } as const;
const LENS_TRAIL = { duration: 460, dampingRatio: 0.92 } as const;
const LENS_SETTLE = { duration: 480, dampingRatio: 0.62 } as const;
/** How much the lens swells while it travels: just short of the bar's own height. */
const LENS_GROW = 0.08;
/** Even gap between the lens and the bar's edge, so their curves stay parallel. */
const LENS_GAP = space.xs;
/** Width kept for the + in the middle; the four tabs share the rest. */
const PLUS_SLOT = 59;
/** The lens is lighter than the bar in dark mode and darker in light mode. */
const LENS_FILL = { dark: 'rgba(255,255,255,0.11)', light: 'rgba(10,10,10,0.07)' } as const;
/** The whole bar dips and springs back on every tap: small, but you can see it. */
const BAR_BOUNCE = { duration: 420, dampingRatio: 0.5 } as const;

/**
 * Lens behind the selected tab, `x` from the bar's left edge and as wide as the
 * tab. It fills the bar's height so the icon and label always sit well inside
 * it. On a tab change it swells slightly and turns brighter, stretches toward
 * the new tab, then shrinks back into place. It only ever moves by transform
 * (slide and scale), never by layout. The bar already blurs what is behind it,
 * so the lens is a plain translucent fill.
 */
function TabBubble({ x, width }: { x: number; width: number }) {
  const { scheme } = useTheme();
  const left = useSharedValue(x);
  const right = useSharedValue(x + width);
  const lift = useSharedValue(0);

  useEffect(() => {
    const from = left.get();
    if (x === from) return;
    const forward = x > from;
    left.set(withSpring(x, forward ? LENS_TRAIL : LENS_LEAD));
    right.set(withSpring(x + width, forward ? LENS_LEAD : LENS_TRAIL));
    lift.set(withSequence(
      withTiming(1, { duration: 140, easing: Ease.out(Ease.cubic) }),
      withDelay(120, withSpring(0, LENS_SETTLE)),
    ));
  }, [x, width, left, right, lift]);

  const style = useAnimatedStyle(() => {
    const stretch = (right.get() - left.get()) / width;
    const grow = 1 + LENS_GROW * lift.get();
    // Swelling or bouncing at either end, it presses against the bar's edge instead of poking out
    const swell = (stretch * width * (grow - 1)) / 2;
    const barWidth = 4 * width + PLUS_SLOT + 2 * LENS_GAP;
    const l = Math.max(left.get() - swell, 1);
    const r = Math.min(right.get() + swell, barWidth - 1);
    // Stretched wide it flattens a touch, squeezed narrow it stands a touch taller
    const squash = 1 - Math.min(Math.max(stretch - 1, -0.3), 1) * 0.1;
    return {
      transform: [
        { translateX: (l + r) / 2 - width / 2 },
        { scaleX: (r - l) / width },
        { scaleY: grow * squash },
      ],
    };
  });
  const shine = useAnimatedStyle(() => ({ opacity: 0.1 * lift.get() }));

  const radius = layout.tabRow / 2 - LENS_GAP;
  const { rim, rimTop } = glass[scheme].card;
  return (
    <Animated.View
      pointerEvents="none"
      style={[{
        position: 'absolute', top: LENS_GAP, bottom: LENS_GAP, left: 0, width, borderRadius: radius,
        backgroundColor: LENS_FILL[scheme], borderWidth: 1, borderColor: rim, borderTopColor: rimTop,
      }, style]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: '#fff' }, shine]} />
    </Animated.View>
  );
}

/**
 * Floating glass pill: four destinations with the log button in the centre.
 * It hovers over the screens with rounded ends, so content shows through,
 * blurred, as it scrolls under. It sits fully above the home indicator. The +
 * stays solid and opens the same log menu on every tab.
 */
function VoltTabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const { c } = useTheme();
  const bottom = useTabBarBottom();
  const { openMenu } = useLogSheets();
  const activeKey = state.routes[state.index]?.key;
  const [tabWidth, setTabWidth] = useState(0);
  const press = useSharedValue(1);
  const barStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.get() }] }));
  const bounce = () => press.set(withSequence(withTiming(0.97, { duration: 90 }), withSpring(1, BAR_BOUNCE)));

  // Switch tabs the way the built-in bar does: announce the press (so a screen can
  // react, for example scroll to top), then let the navigator change tab.
  const goTo = (route: TabRoute) => {
    bounce();
    const event = emitter?.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (route.key === activeKey || event?.defaultPrevented) return;
    haptic('light');
    navigateToTab(route.key);
  };

  const left = state.routes.slice(0, 2);
  const right = state.routes.slice(2, 4);

  return (
    <Animated.View
      onLayout={e => setTabWidth((e.nativeEvent.layout.width - 2 * LENS_GAP - PLUS_SLOT) / 4)}
      style={[{
        position: 'absolute', left: TAB_BAR_SIDE, right: TAB_BAR_SIDE, bottom,
        height: layout.tabRow, borderRadius: layout.tabRow / 2,
        shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 10 },
        elevation: 12,
      }, barStyle]}
    >
      <GlassFill kind="bar" radius={layout.tabRow / 2} />
      {tabWidth > 0 && <TabBubble x={LENS_GAP + state.index * tabWidth + (state.index < 2 ? 0 : PLUS_SLOT)} width={tabWidth} />}
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: 'row', alignItems: 'center', height: layout.tabRow, paddingHorizontal: LENS_GAP }}
      >
        {left.map(r => <TabButton key={r.key} route={r} active={r.key === activeKey} onPress={() => goTo(r)} />)}
        <View style={{ width: PLUS_SLOT, alignItems: 'center' }}>
          <PressableScale
            onPress={() => { bounce(); openMenu(); }}
            haptic="medium"
            accessibilityLabel="Log food, a workout, sleep or weight"
            style={{
              width: 50, height: 50, borderRadius: 25,
              backgroundColor: c.accent, borderWidth: 1, borderColor: c.accentBorder,
              alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Ionicons name="add" size={30} color={c.onAccent} />
          </PressableScale>
        </View>
        {right.map(r => <TabButton key={r.key} route={r} active={r.key === activeKey} onPress={() => goTo(r)} />)}
      </View>
    </Animated.View>
  );
}

// ─── Layout ────────────────────────────────────────────────────────────────────

export default function TabLayout() {
  const { c } = useTheme();
  return (
    <LogSheetsProvider>
      <Tabs
        tabBar={(props) => <VoltTabBar {...(props as unknown as TabBarProps)} />}
        screenOptions={{
          headerShown: false, sceneStyle: { backgroundColor: c.bg },
          animation: 'fade',
          transitionSpec: { animation: 'timing', config: { duration: 150, easing: Easing.out(Easing.cubic) } },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Today' }} />
        <Tabs.Screen name="train" options={{ title: 'Train' }} />
        <Tabs.Screen name="food" options={{ title: 'Food' }} />
        <Tabs.Screen name="progress" options={{ title: 'Progress' }} />
      </Tabs>
    </LogSheetsProvider>
  );
}
