import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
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

// ─── Glass ─────────────────────────────────────────────────────────────────────

/**
 * The tint laid over the blur. It is what keeps the labels readable: with solid
 * lime (#C6FF3D) or solid near-white behind the bar and no help from the blur at
 * all, the inactive label still measures 5.0:1 or better. Lower the alpha and
 * that no longer holds. Light mode is the mirror case: solid black behind a light bar.
 */
const GLASS = {
  blur: 50,
  dark: { tint: 'rgba(0,0,0,0.83)', edge: 'rgba(255,255,255,0.28)' },
  light: { tint: 'rgba(244,244,240,0.90)', edge: 'rgba(10,10,10,0.16)' },
} as const;

/**
 * Whether to draw the bar as glass. Android gets the solid bar because its blur
 * is not reliable on every phone. iOS gets it when Reduce Transparency is on.
 */
function useGlass(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let live = true;
    AccessibilityInfo.isReduceTransparencyEnabled().then(on => { if (live) setReduce(on); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
    return () => { live = false; sub.remove(); };
  }, []);
  return Platform.OS !== 'android' && !reduce;
}

/**
 * Floating glass bar: four destinations with the log button in the centre. It
 * sits over the screens so content shows through, blurred, as it scrolls under.
 * The tab row stays fully above the home indicator. The + stays solid and opens
 * the same log menu on every tab.
 */
function VoltTabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const { c, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const glass = useGlass();
  const look = GLASS[scheme];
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
        position: 'absolute', left: 0, right: 0, bottom: 0,
        overflow: 'hidden',
        backgroundColor: glass ? 'transparent' : c.bg,
        borderTopWidth: 1,
        borderTopColor: glass ? look.edge : c.line,
        paddingBottom: insets.bottom,
        paddingHorizontal: space.md,
      }}
    >
      {glass && (
        <>
          <BlurView tint={scheme} intensity={GLASS.blur} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: look.tint }]} />
        </>
      )}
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
