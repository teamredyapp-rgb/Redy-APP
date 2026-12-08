import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { Easing, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { LogSheetsProvider, useLogSheets } from '@/components/log/LogSheets';
import { PressableScale, Txt, type IconName } from '@/components/ui';
import { GlassFill } from '@/components/ui/Glass';
import { TAB_BAR_SIDE, useTabBarBottom } from '@/components/ui/useTabBarSpace';
import { font, haptic, layout, space, spring, useTheme } from '@/theme';

// ─── Tabs ──────────────────────────────────────────────────────────────────────

const TABS: Record<string, { on: IconName; off: IconName; label: string }> = {
  index: { on: 'today', off: 'today-outline', label: 'Today' },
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
 * heavier label. The icon settles in on a small spring when the tab becomes active.
 */
function TabButton({ route, active, onPress }: { route: TabRoute; active: boolean; onPress: () => void }) {
  const { c, scheme } = useTheme();
  const cfg = TABS[route.name];
  const pop = useSharedValue(1);

  useEffect(() => {
    if (active) pop.set(withSequence(withTiming(0.86, { duration: 60 }), withSpring(1, spring.snappy)));
  }, [active, pop]);

  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  if (!cfg) return null;

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={cfg.label}
      style={{ flex: 1, height: layout.tabRow, alignItems: 'center', justifyContent: 'center', gap: 3 }}
    >
      <Animated.View style={iconStyle}>
        <Ionicons name={active ? cfg.on : cfg.off} size={24} color={active ? c.accentFg : INACTIVE[scheme]} />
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

/** The bubble's leading edge: brisk, with a small bounce as it lands. */
const BUBBLE_LEAD = { duration: 260, dampingRatio: 0.75 } as const;

/**
 * Glass bubble behind the selected tab. `slot` is its place among the bar's five
 * equal slots (the + holds the middle one) and `width` is one slot's width. On a
 * tab change the edge facing the new tab leaves first and the other edge follows,
 * so the bubble stretches and swells on the way and closes up when it arrives.
 * It is clipped to the bar, so the bounce at either end cannot poke out.
 */
function TabBubble({ slot, width }: { slot: number; width: number }) {
  const left = useSharedValue(space.sm + slot * width);
  const right = useSharedValue(space.sm + (slot + 1) * width);

  useEffect(() => {
    const to = space.sm + slot * width;
    const forward = to > left.get();
    left.set(withSpring(to, forward ? spring.smooth : BUBBLE_LEAD));
    right.set(withSpring(to + width, forward ? BUBBLE_LEAD : spring.smooth));
  }, [slot, width, left, right]);

  const style = useAnimatedStyle(() => {
    const w = right.get() - left.get();
    return { left: left.get(), width: w, transform: [{ scaleY: 1 + Math.min(w / width - 1, 0.4) * 0.25 }] };
  });

  const radius = layout.tabRow / 2 - space.sm;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: layout.tabRow / 2, overflow: 'hidden' }]}>
      <Animated.View style={[{ position: 'absolute', top: space.sm, bottom: space.sm, borderRadius: radius }, style]}>
        <GlassFill radius={radius} />
      </Animated.View>
    </View>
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
  const [slotWidth, setSlotWidth] = useState(0);

  // Switch tabs the way the built-in bar does: announce the press (so a screen can
  // react, for example scroll to top), then let the navigator change tab.
  const goTo = (route: TabRoute) => {
    const event = emitter?.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (route.key === activeKey || event?.defaultPrevented) return;
    haptic('light');
    navigateToTab(route.key);
  };

  const left = state.routes.slice(0, 2);
  const right = state.routes.slice(2, 4);

  return (
    <View
      onLayout={e => setSlotWidth((e.nativeEvent.layout.width - 2 * space.sm) / 5)}
      style={{
        position: 'absolute', left: TAB_BAR_SIDE, right: TAB_BAR_SIDE, bottom,
        height: layout.tabRow, borderRadius: layout.tabRow / 2,
        shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 10 },
        elevation: 12,
      }}
    >
      <GlassFill kind="bar" radius={layout.tabRow / 2} />
      {slotWidth > 0 && <TabBubble slot={state.index < 2 ? state.index : state.index + 1} width={slotWidth} />}
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: 'row', alignItems: 'center', height: layout.tabRow, paddingHorizontal: space.sm }}
      >
        {left.map(r => <TabButton key={r.key} route={r} active={r.key === activeKey} onPress={() => goTo(r)} />)}
        <View style={{ flex: 1, alignItems: 'center' }}>
          <PressableScale
            onPress={openMenu}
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
    </View>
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
