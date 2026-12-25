/**
 * Level up, over the whole screen. The profile's gender picks the picture: a body in
 * front of the number, or the number cut into one stripe per level. Tap to close.
 */

import { Image } from 'expo-image';
import { useEffect, useId, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { FIGURES, hasFigure } from '@/constants/figures';
import { bigNumber, numberHeight, numberWidth } from '@/lib/bigNumber';
import type { XPEntry } from '@/lib/progressData';
import { xpForLevel } from '@/lib/xp';
import { font, layout, makeStyles, spring, useTheme } from '@/theme';

/** The picture is drawn on a 393 by 620 sheet and scaled to the phone. */
const ART = { width: 393, height: 620 };
/** Room kept free under the picture for the words. */
const WORDS = 232;
/** The body stands in front of the number: head at 112, feet at 620. */
const BODY = { top: 97.8, left: 0.2, width: 393.6, height: 532.8 };
const TOP_LEVEL = 100;
const STRIPES = 10;

export interface LevelUpInfo { level: number; totalXP: number }

/** Levels 10 to 19 are almost as tall as they are wide. Their stripes are numbered down the 1. */
const isTeen = (level: number) => level >= 10 && level <= 19;

const WIDE = { width: 368, maxHeight: 460, centerX: ART.width / 2, tracking: -54 };
/** Behind a body the number starts right under the clock, so it shows above the shoulders. */
const behindBody = (level: number) => bigNumber(level, { ...WIDE, top: () => 60 });
const striped = (level: number) => (isTeen(level)
  ? bigNumber(level, { ...WIDE, top: () => 76 })
  : bigNumber(level, { width: 365, maxHeight: 500, centerX: ART.width / 2, tracking: -30, top: height => 338 - height / 2 }));

// ─── The number, one stripe per level ──────────────────────────────────────────

const DARK_VIOLET = [112, 80, 236];
const PALE_VIOLET = [200, 184, 255];
/** With ten stripes in one narrow number, the light end is lighter to keep them apart. */
const PALEST_VIOLET = [214, 202, 255];
const INK = '#0A0A0A';

/** The newest level on top in lime. A stripe is as tall as the XP its level takes. */
function StripedNumber({ level, k }: { level: number; k: number }) {
  const { c } = useTheme();
  const clip = useId().replace(/\W/g, '');
  const pale = isTeen(level) ? PALEST_VIOLET : PALE_VIOLET;
  const { path, stripes } = useMemo(() => {
    const number = striped(level);
    const levels = Array.from({ length: Math.min(level, STRIPES) }, (_, i) => level - i);
    const total = levels.reduce((sum, l) => sum + xpForLevel(l), 0);
    const gap = Math.min(6, 24 / levels.length + 1);
    let y = number.top;
    let lastX: number | null = null;
    return {
      path: number.path,
      stripes: levels.map((l, i) => {
        const full = (xpForLevel(l) / total) * number.height;
        const height = i === levels.length - 1 ? full : full - gap;
        const stripe = { l, y, height, mix: levels.length < 3 ? 0.55 : 1 - (i - 1) / (levels.length - 2), label: null as { x: number; size: number } | null };
        const middle = y + height / 2;
        y += full;
        if (levels.length === 1) return stripe;
        // Its level is written where the stripe is wide enough, as near as it can be to the one above
        for (let size = Math.min(height * 0.78, 96); size > 9; size -= 2) {
          const need = numberWidth(l, size) + 8;
          const spots = number.room(middle - numberHeight(size) / 2, middle + numberHeight(size) / 2)
            .filter(([a, b]) => b - a >= need)
            .map(([a, b]) => (a + b) / 2);
          if (spots.length === 0) continue;
          const near = isTeen(level) ? number.stem : lastX;
          const x = near === null ? spots[spots.length - 1] : spots.reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a));
          lastX = isTeen(level) ? number.stem : x;
          stripe.label = { x: lastX, size };
          break;
        }
        return stripe;
      }),
    };
  }, [level]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${ART.width} ${ART.height}`}>
        <Defs><ClipPath id={clip}><Path d={path} /></ClipPath></Defs>
        <G clipPath={`url(#${clip})`}>
          {stripes.map((s, i) => (
            <Rect
              key={s.l} x={0} y={s.y} width={ART.width} height={s.height}
              fill={i === 0 ? c.accent : `rgb(${DARK_VIOLET.map((v, j) => Math.round(v + (pale[j] - v) * s.mix)).join(',')})`}
            />
          ))}
        </G>
      </Svg>
      {stripes.map(s => s.label && (
        <View key={s.l} style={[styles.label, { left: (s.label.x - 60) * k, top: s.y * k, width: 120 * k, height: s.height * k }]}>
          <Big size={s.label.size * k} black color={INK} maxFontSizeMultiplier={1}>{s.l}</Big>
        </View>
      ))}
    </View>
  );
}

// ─── The number behind a body ──────────────────────────────────────────────────

function BodyNumber({ level, gender, k }: { level: number; gender: keyof typeof FIGURES; k: number }) {
  const { c } = useTheme();
  const path = useMemo(() => behindBody(level).path, [level]);
  const figure = FIGURES[gender];
  if (!figure) {
    return (
      <View style={[styles.blank, { left: 20 * k, top: 70 * k, width: 353 * k, height: 530 * k }]}>
        <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: font.bold, fontSize: 26, color: c.textSoft }}>Placeholder</Text>
      </View>
    );
  }
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${ART.width} ${ART.height}`}><Path d={path} fill={c.accent} /></Svg>
      <Image
        source={figure}
        contentFit="fill"
        style={{ position: 'absolute', left: BODY.left * k, top: BODY.top * k, width: BODY.width * k, height: BODY.height * k }}
      />
    </View>
  );
}

// ─── The screen ────────────────────────────────────────────────────────────────

/** "since October", from the first XP on record; "so far" when the record doesn't go back to the start. */
function sinceText(xp: readonly XPEntry[] | undefined, totalXP: number): string {
  let first = '';
  let sum = 0;
  for (const e of xp ?? []) {
    sum += e.amount;
    if (!first || e.created_at < first) first = e.created_at;
  }
  // The goal that raised the level may not be in the record yet
  if (!first || sum + 100 < totalXP) return 'so far';
  return `since ${new Date(first).toLocaleDateString('en-US', { month: 'long' })}`;
}

function LevelUp({ info, gender, since, onDismiss }: {
  info: LevelUpInfo; gender: string | null | undefined; since: readonly XPEntry[] | undefined; onDismiss: () => void;
}) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const k = Math.min(width / ART.width, (height - WORDS) / ART.height);
  const { level, totalXP } = info;

  const pop = useSharedValue(0.86);
  useEffect(() => { pop.set(withSpring(1, spring.hero)); }, [pop]);
  const art = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));

  const next = level >= TOP_LEVEL ? 'That is the top level.'
    : hasFigure(gender) ? `Next stop, level ${level + 1}.`
    : level > STRIPES ? 'These are your last ten levels.' : 'One stripe per level. Lime is the new one.';

  return (
    <Pressable
      onPress={onDismiss}
      accessibilityRole="button"
      accessibilityLabel={`Level ${level}. ${totalXP.toLocaleString()} XP ${sinceText(since, totalXP)}.`}
      accessibilityHint="Closes this screen"
      style={s.screen}
    >
      <Animated.View style={[{ width: ART.width * k, height: ART.height * k, alignSelf: 'center' }, art]}>
        {hasFigure(gender) ? <BodyNumber level={level} gender={gender} k={k} /> : <StripedNumber level={level} k={k} />}
      </Animated.View>
      <View style={[s.words, { paddingBottom: Math.max(insets.bottom, 20) + 12 }]}>
        <Big size={(level > 99 ? 84 : 104) * Math.min(k, 1)} black line={0.82} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={{ marginLeft: -3 }}>
          Level {level}
        </Big>
        <Text maxFontSizeMultiplier={1.2} style={s.line}>
          <Text style={s.xp}>{totalXP.toLocaleString()} XP</Text> {sinceText(since, totalXP)}. {next}
        </Text>
        <Txt variant="sub" tone="muted" maxFontSizeMultiplier={1.2} style={{ fontSize: 16 }}>Tap anywhere to close</Txt>
      </View>
    </Pressable>
  );
}

export function LevelUpOverlay({ info, gender, since, onDismiss }: {
  info: LevelUpInfo | null;
  gender: string | null | undefined;
  /** Every XP entry on record, to say when it started. */
  since: readonly XPEntry[] | undefined;
  onDismiss: () => void;
}) {
  // Kept while the screen fades out
  const [shown, setShown] = useState(info);
  if (info && info !== shown) setShown(info);
  return (
    <Modal visible={!!info} animationType="fade" onRequestClose={onDismiss} statusBarTranslucent>
      {shown && <LevelUp info={shown} gender={gender} since={since} onDismiss={onDismiss} />}
    </Modal>
  );
}

const styles = StyleSheet.create({
  label: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  blank: {
    position: 'absolute', alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderStyle: 'dashed', borderColor: '#6A6A73', borderRadius: 18,
  },
});

const useStyles = makeStyles(c => ({
  screen: { flex: 1, justifyContent: 'flex-end', backgroundColor: c.bg },
  words: { minHeight: WORDS, justifyContent: 'flex-end', paddingHorizontal: layout.screenPad + 2 },
  line: { fontFamily: font.semibold, fontSize: 20, lineHeight: 27, color: c.textSoft, marginTop: 14, marginBottom: 8 },
  xp: { fontFamily: font.bold, color: c.violet },
}));
