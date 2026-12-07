import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LogSheetsProvider, useLogSheets } from '@/components/log/LogSheets';
import { PressableScale, Txt, type IconName } from '@/components/ui';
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
  const { c } = useTheme();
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
        <Ionicons name={active ? cfg.on : cfg.off} size={24} color={active ? c.accentFg : c.textMuted} />
      </Animated.View>
      <Txt
        variant="tab"
        tone={active ? 'text' : 'muted'}
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        style={active ? { fontFamily: font.bold } : undefined}
      >
        {cfg.label}
      </Txt>
    </PressableScale>
  );
}

/**
 * Docked bar: four destinations with the log button in the centre. Neutral
 * colours, one hairline above it, and it sits fully above the home indicator.
 * The + opens the same log menu on every tab.
 */
function VoltTabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { openMenu } = useLogSheets();
  const activeKey = state.routes[state.index]?.key;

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
      style={{
        backgroundColor: c.bg,
        borderTopWidth: 1,
        borderTopColor: c.line,
        paddingBottom: insets.bottom,
        paddingHorizontal: space.md,
      }}
    >
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'center', height: layout.tabRow }}>
        {left.map(r => <TabButton key={r.key} route={r} active={r.key === activeKey} onPress={() => goTo(r)} />)}
        <View style={{ flex: 1, alignItems: 'center' }}>
          <PressableScale
            onPress={openMenu}
            haptic="medium"
            accessibilityLabel="Log food, a workout, sleep or weight"
            style={{
              width: 52, height: 52, borderRadius: 26,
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
        screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: c.bg } }}
      >
        <Tabs.Screen name="index" options={{ title: 'Today' }} />
        <Tabs.Screen name="train" options={{ title: 'Train' }} />
        <Tabs.Screen name="food" options={{ title: 'Food' }} />
        <Tabs.Screen name="progress" options={{ title: 'Progress' }} />
      </Tabs>
    </LogSheetsProvider>
  );
}
