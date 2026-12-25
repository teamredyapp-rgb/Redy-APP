import { Tabs } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { Easing, StyleSheet, View, type LayoutRectangle, type ViewStyle } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LogSheetsProvider, useLogSheets } from '@/components/log/LogSheets';
import { PressableScale, Txt } from '@/components/ui';
import { font, haptic, minHit, space, spring, tight, type, useTheme } from '@/theme';

// ─── Tabs ──────────────────────────────────────────────────────────────────────

const LABELS: Record<string, string> = { index: 'Today', train: 'Train', food: 'Food', progress: 'Progress' };

interface TabRoute { name: string; key: string }

/** What the navigator hands the tab bar (the parts used here). */
interface TabBarProps {
  state: { index: number; routes: TabRoute[] };
  descriptors: Record<string, { options: { tabBarStyle?: unknown } }>;
  emitter?: { emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented?: boolean } | undefined };
  navigateToTab: (key: string) => void;
}

/** Names of the tabs you are not on. */
const QUIET = '#8E8E96';
const EDGE = '#1B1B1F';
/** Labels stop growing here, so all five always fit on one line. */
const MAX_SCALE = 1.3;

/** A name in the bar. The one you are on turns dark as the white tile arrives behind it. */
function TabButton({ label, active, onPress, onLayout }: {
  label: string; active: boolean; onPress: () => void; onLayout: (box: LayoutRectangle) => void;
}) {
  const { c } = useTheme();
  const on = useSharedValue(active ? 1 : 0);
  useEffect(() => { on.set(withSpring(active ? 1 : 0, spring.snappy)); }, [active, on]);
  const color = useAnimatedStyle(() => ({ color: interpolateColor(on.get(), [0, 1], [QUIET, c.onAccent]) }));

  return (
    <PressableScale
      onPress={onPress}
      onLayout={e => onLayout(e.nativeEvent.layout)}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      style={styles.tab}
    >
      <Animated.Text
        numberOfLines={1}
        maxFontSizeMultiplier={MAX_SCALE}
        style={[type.tab, tight('tab'), active && { fontFamily: font.displayBlack }, color]}
      >
        {label}
      </Animated.Text>
    </PressableScale>
  );
}

/** The white tile behind the tab you are on. It slides to the next one. */
function Tile({ box }: { box: LayoutRectangle }) {
  const { c } = useTheme();
  const x = useSharedValue(box.x);
  const width = useSharedValue(box.width);
  useEffect(() => {
    x.set(withSpring(box.x, spring.snappy));
    width.set(withSpring(box.width, spring.snappy));
  }, [box.x, box.width, x, width]);
  const place = useAnimatedStyle(() => ({ width: width.get(), transform: [{ translateX: x.get() }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.tile, { top: box.y, height: box.height, backgroundColor: c.selected }, place]}
    />
  );
}

/**
 * The bar along the bottom: four names, with + Log in the middle. It sits under
 * the screens instead of floating over them, so nothing is hidden behind it.
 * + Log opens the same menu on every tab.
 */
function TabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const { c } = useTheme();
  const { openMenu } = useLogSheets();
  const bottom = Math.max(useSafeAreaInsets().bottom, space.xs);
  const activeKey = state.routes[state.index]?.key;
  const [boxes, setBoxes] = useState<Record<string, LayoutRectangle>>({});

  // Switch tabs the way the built-in bar does: announce the press (so a screen can
  // react, for example scroll to top), then let the navigator change tab.
  const goTo = (route: TabRoute) => {
    const event = emitter?.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (route.key === activeKey || event?.defaultPrevented) return;
    haptic('light');
    navigateToTab(route.key);
  };

  // A screen that takes over, such as food search, asks for the bar to go
  const asked = StyleSheet.flatten(descriptors[activeKey]?.options.tabBarStyle as ViewStyle | undefined);
  if (asked?.display === 'none') return null;

  return (
    <View style={{ backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: EDGE, paddingBottom: bottom }}>
      <View accessibilityRole="tablist" style={styles.row}>
        {boxes[activeKey] && <Tile box={boxes[activeKey]} />}
        {state.routes.map((route, i) => (
          <Fragment key={route.key}>
            {i === 2 && (
              <PressableScale
                onPress={openMenu}
                haptic="medium"
                accessibilityLabel="Log food, a workout, sleep or weight"
                style={[styles.tab, { borderWidth: 1.5, borderColor: c.text }]}
              >
                <Txt variant="tab" numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>+ Log</Txt>
              </PressableScale>
            )}
            <TabButton
              label={LABELS[route.name] ?? route.name}
              active={route.key === activeKey}
              onPress={() => goTo(route)}
              onLayout={box => setBoxes(prev => ({ ...prev, [route.key]: box }))}
            />
          </Fragment>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.xs, paddingTop: space.sm, paddingHorizontal: 10, paddingBottom: 6 },
  // As wide as its name, then an equal share of what is left
  tab: {
    flexGrow: 1, minHeight: Math.max(46, minHit), borderRadius: 12,
    paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center',
  },
  tile: { position: 'absolute', left: 0, borderRadius: 12, boxShadow: 'inset 0px -3px 0px rgba(0,0,0,0.18)' },
});

// ─── Layout ────────────────────────────────────────────────────────────────────

export default function TabLayout() {
  const { c } = useTheme();
  return (
    <LogSheetsProvider>
      <Tabs
        tabBar={(props) => <TabBar {...(props as unknown as TabBarProps)} />}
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
