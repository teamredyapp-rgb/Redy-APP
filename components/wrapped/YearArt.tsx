/**
 * The first slide's picture. The profile's gender picks it: a body from the front and the
 * back in front of the year, or the year itself with one stripe per muscle.
 */

import { useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import { BodyArt } from '@/components/BodyArt';
import { Txt } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { SIDES, type FIGURES } from '@/constants/figures';
import { bigNumber } from '@/lib/bigNumber';
import { HEAT, shareStep, yearColours } from '@/lib/muscles';
import type { WrappedData } from '@/lib/wrapped';
import { font, useTheme } from '@/theme';
import { Sheet, SHORT, useStage } from './stage';

const SHEET = { width: 393, height: 852 };

// ─── The year in violet, and who stands in front of it ─────────────────────────

/** Alone, for the screens before the story. */
export function YearNumber({ year }: { year: number }) {
  const { c } = useTheme();
  const path = useMemo(() => bigNumber(year, { width: 359, maxHeight: 160, left: 21.5, tracking: -21, top: () => 136.5 }).path, [year]);
  return <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}><Path d={path} fill={c.violet} /></Svg>;
}

/** Head at 176, feet at 500. */
const BODY = { top: 167, width: 250, height: 338.5 };
const STANDS = [{ x: 87, name: 'Front' }, { x: 305, name: 'Back' }] as const;

export function YearBodies({ d, gender }: { d: WrappedData; gender: keyof typeof FIGURES }) {
  const { k } = useStage();
  const { c } = useTheme();
  const colours = useMemo(() => yearColours(d.lifts), [d.lifts]);
  const sides = SIDES[gender];
  return (
    <Sheet>
      <YearNumber year={d.year} />
      {sides ? STANDS.map(({ x, name }, i) => (
        <View key={name} style={StyleSheet.absoluteFill}>
          <BodyArt
            look={{ view: sides[i], colours }}
            style={{ position: 'absolute', top: BODY.top * k, left: (x - BODY.width / 2) * k, width: BODY.width * k, height: BODY.height * k }}
          />
          {/* On a short phone the title starts here */}
          {k >= SHORT && <Txt variant="label" maxFontSizeMultiplier={1} style={{ position: 'absolute', top: 507 * k, left: (x - 40) * k, width: 80 * k, textAlign: 'center' }}>{name}</Txt>}
        </View>
      )) : (
        <View style={[styles.blank, { left: 20 * k, top: 300 * k, width: 353 * k, height: 220 * k }]}>
          <Txt maxFontSizeMultiplier={1.3} style={{ fontFamily: font.bold, fontSize: 26, lineHeight: 34, color: c.textSoft }}>Placeholder</Txt>
        </View>
      )}
    </Sheet>
  );
}

// ─── The year, one stripe per muscle ───────────────────────────────────────────

/** Two digits to a line, the lines this far apart. */
const LINES = { left: 24, width: 275, height: 246, top: 140, pitch: 255.5 };
const TALL = LINES.pitch + LINES.height;
const GAP = 3;
/** A stripe is never thinner than its own label. */
const THINNEST = 40;
const FEW_TEXT = '#9A82FF';

function stripeHeights(sets: readonly number[]): number[] {
  const total = sets.reduce((a, b) => a + b, 0);
  const thin = sets.map(n => (n / total) * TALL < THINNEST);
  const rest = sets.reduce((a, n, i) => (thin[i] ? a : a + n), 0);
  const left = TALL - thin.filter(Boolean).length * THINNEST;
  return sets.map((n, i) => (thin[i] ? THINNEST : (n / rest) * left));
}

export function StripedYear({ d }: { d: WrappedData }) {
  const { k } = useStage();
  const { c } = useTheme();
  const clip = useId().replace(/\W/g, '');
  const { path, stripes } = useMemo(() => {
    const line = (n: number, row: number) => bigNumber(n, {
      width: LINES.width, maxHeight: LINES.height, left: LINES.left, tracking: 0, top: () => LINES.top + row * LINES.pitch,
    }).path;
    // The muscle that got the least is on top
    const muscles = [...d.muscles].reverse();
    const heights = stripeHeights(muscles.map(m => m.sets));
    const most = d.muscles[0]?.sets ?? 1;
    return {
      path: line(Math.floor(d.year / 100), 0) + line(d.year % 100, 1),
      stripes: muscles.map((m, i) => ({
        ...m,
        y: heights.slice(0, i).reduce((y, h) => y + h, LINES.top),
        height: heights[i],
        step: shareStep(m.sets / most) ?? 'few',
      })),
    };
  }, [d.muscles, d.year]);

  return (
    <Sheet>
      <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}>
        <Defs><ClipPath id={clip}><Path d={path} /></ClipPath></Defs>
        <G clipPath={`url(#${clip})`}>
          {stripes.length === 0 && <Rect x={0} y={LINES.top} width={SHEET.width} height={TALL} fill={c.violet} />}
          {stripes.map((s, i) => (
            <Rect key={s.name} x={0} y={s.y} width={SHEET.width} height={i === stripes.length - 1 ? s.height + GAP : s.height - GAP} fill={HEAT[s.step]} />
          ))}
        </G>
      </Svg>
      {stripes.map(s => (
        <View key={s.name} accessible accessibilityLabel={`${s.name}, ${s.sets} sets`} style={[styles.count, { left: 308 * k, top: s.y * k, height: (s.height - GAP) * k }]}>
          <Big size={(s.height > 48 ? 34 : 24) * k} black color={s.step === 'few' ? FEW_TEXT : HEAT[s.step]} maxFontSizeMultiplier={1}>{s.sets}</Big>
          <Txt variant="numSm" maxFontSizeMultiplier={1} numberOfLines={1} style={{ fontSize: 15 * k, lineHeight: 17 * k }}>{s.name}</Txt>
        </View>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  count: { position: 'absolute', justifyContent: 'center' },
  blank: {
    position: 'absolute', alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderStyle: 'dashed', borderColor: '#6A6A73', borderRadius: 18,
  },
});
