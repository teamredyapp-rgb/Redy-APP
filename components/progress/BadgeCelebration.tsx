/**
 * A badge, just earned: its plate over the whole screen, what you did for it and the
 * steps still ahead. Tap anywhere to close.
 */

import { useEffect } from 'react';
import { Modal, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Txt } from '@/components/ui';
import { Big, BigName } from '@/components/ui/figures';
import type { BadgeState } from '@/lib/achievements';
import { fitName } from '@/lib/bigNumber';
import { haptic, makeStyles, spring } from '@/theme';
import { METAL, badgeIcon, earnedText, metalFill, plateNumber } from './badges';
import { Steps } from './Steps';

const DRAWN = { width: 393, height: 852 };
const PLATE = 286;
const DISH = 236;
const INK = '#1E0E04';
const glow = (hex: string) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},0.42)`;

export function BadgeCelebration({ badge, badges, onDone }: { badge: BadgeState; badges: readonly BadgeState[]; onDone: () => void }) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const k = Math.min(width / DRAWN.width, height / DRAWN.height, 1.25);
  const [, middle, dark] = METAL[badge.tier];
  const number = plateNumber(badge);
  const text = earnedText(badge, badges);

  const pop = useSharedValue(0.82);
  useEffect(() => { haptic('success'); pop.set(withSpring(1, spring.hero)); }, [pop]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));

  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={onDone}>
      <Pressable
        style={[s.page, { paddingTop: insets.top }]}
        onPress={onDone}
        accessibilityRole="button"
        accessibilityLabel={`Badge earned: ${badge.name}, ${badge.tier}. ${text}`}
        accessibilityHint="Closes this screen"
      >
        <View style={s.middle}>
          <Animated.View
            style={[s.round, {
              width: PLATE * k, height: PLATE * k,
              backgroundImage: metalFill(badge.tier),
              boxShadow: `inset 0px 3px 1px rgba(255,255,255,0.75), inset 0px -5px 6px rgba(0,0,0,0.35), 0px 0px 0px 8px #000000, 0px 0px 0px 10px ${dark}, 0px 0px 110px ${glow(middle)}`,
            }, popStyle]}
          >
            <View style={[s.round, s.dish, { width: DISH * k, height: DISH * k, paddingBottom: 10 * k }]}>
              <Icon name={badgeIcon(badge)} size={42 * k} color={INK} />
              <Big size={(number.length > 3 ? 84 : 104) * k} black color={INK} maxFontSizeMultiplier={1} style={{ letterSpacing: -1, marginTop: -11 * k }}>{number}</Big>
            </View>
          </Animated.View>
          <View style={{ marginTop: 40 * k, alignSelf: 'stretch' }}>
            <BigName size={fitName(badge.name, width - 40, 88 * k)} line={0.84} center maxFontSizeMultiplier={1}>{badge.name}</BigName>
          </View>
          <Txt variant="numSm" tone="soft" maxFontSizeMultiplier={1.2} style={s.text}>{text}</Txt>
          <Steps badge={badge} badges={badges} />
        </View>
        <Txt tone="muted" maxFontSizeMultiplier={1.2} style={{ fontSize: 16, textAlign: 'center', paddingBottom: insets.bottom + 12 }}>Tap anywhere to close</Txt>
      </Pressable>
    </Modal>
  );
}

const useStyles = makeStyles(c => ({
  page: { flex: 1, backgroundColor: c.bg },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  round: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  dish: {
    backgroundImage: 'linear-gradient(330deg, rgba(255,226,198,0.35), rgba(120,66,32,0.22))',
    boxShadow: 'inset 0px 0px 0px 2px rgba(60,28,8,0.45), 0px 0px 0px 1.5px rgba(255,235,215,0.55), inset 0px 10px 24px rgba(60,28,8,0.28)',
  },
  text: { fontSize: 18, lineHeight: 25, textAlign: 'center', marginTop: 14, marginBottom: 22 },
}));
