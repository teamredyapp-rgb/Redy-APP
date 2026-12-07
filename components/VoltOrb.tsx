/**
 * VoltOrb: the level gauge. A sphere of about 400 flat dots; the rows lit from
 * the bottom up show progress (0 to 1). Geometry follows design/orb.html.
 *
 * Cheap by design: every dot of one kind (lit/unlit, front/back) goes into a
 * single SVG path, so the whole sphere is 4 <Path> elements, not 400 circles.
 * While `active`, a slow timer (14 steps a second, one turn about every 40 s)
 * rebuilds those 4 path strings; only this component re-renders. When it is
 * not active, or Reduce Motion is on, there is no timer at all.
 */

import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme';

const ROWS = 19;
const TILT = 0.36;
const START_ROT = 0.5;
const STEPS_PER_SECOND = 14;
const REVOLUTION_S = 40;
const STEPS = STEPS_PER_SECOND * REVOLUTION_S;
const ROW_STEP_MS = 40;

const COS_T = Math.cos(TILT);
const SIN_T = Math.sin(TILT);

/** Per-row latitude data; alternate rows are offset by half a step. */
const ROW_GEOMETRY = Array.from({ length: ROWS }, (_, i) => {
  const lat = -Math.PI / 2 + (Math.PI * (i + 0.5)) / ROWS;
  const r0 = Math.cos(lat);
  const n = Math.max(1, Math.round(34 * r0));
  return { y0: Math.sin(lat), r0, n, offset: i % 2 ? Math.PI / n : 0 };
});

/** Rows lit for a progress value: row i is lit when (i + 0.5) / ROWS <= progress. */
function litRowsFor(progress: number): number {
  const p = Math.min(Math.max(Number.isFinite(progress) ? progress : 0, 0), 1);
  return Math.min(ROWS, Math.floor(p * ROWS + 0.5));
}

function dot(x: number, y: number, r: number): string {
  const rs = r.toFixed(2);
  const d = (2 * r).toFixed(2);
  return `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${rs} ${rs} 0 1 0 ${d} 0a${rs} ${rs} 0 1 0 -${d} 0`;
}

function buildPaths(size: number, rot: number, litRows: number) {
  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2 - 8;
  const k = size / 240;
  const backR = 1.2 * k;
  const backLit: string[] = [];
  const backOff: string[] = [];
  const frontLit: string[] = [];
  const frontOff: string[] = [];

  ROW_GEOMETRY.forEach(({ y0, r0, n, offset }, i) => {
    const lit = i < litRows;
    for (let j = 0; j < n; j++) {
      const lon = (2 * Math.PI * j) / n + rot + offset;
      const x = r0 * Math.cos(lon);
      const z = r0 * Math.sin(lon);
      const y1 = y0 * COS_T - z * SIN_T;
      const z1 = y0 * SIN_T + z * COS_T;
      const px = cx + x * R;
      const py = cy - y1 * R;
      if (z1 > 0) (lit ? frontLit : frontOff).push(dot(px, py, (1.5 + 1.9 * z1) * k));
      else (lit ? backLit : backOff).push(dot(px, py, backR));
    }
  });

  return {
    backOff: backOff.join(''),
    backLit: backLit.join(''),
    frontOff: frontOff.join(''),
    frontLit: frontLit.join(''),
  };
}

export function VoltOrb({
  size, progress, active = false, accessibilityLabel,
}: {
  size: number;
  /** 0 to 1, fills from the bottom. */
  progress: number;
  /** Turns slowly while true (and Reduce Motion is off). */
  active?: boolean;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const target = litRowsFor(progress);
  const [shownRows, setShownRows] = useState(target);
  const [step, setStep] = useState(0);
  const spinning = active && !reduceMotion;

  // Step the lit rows toward the target one row at a time instead of jumping.
  useEffect(() => {
    if (reduceMotion || shownRows === target) return;
    const t = setTimeout(() => setShownRows(r => r + Math.sign(target - r)), ROW_STEP_MS);
    return () => clearTimeout(t);
  }, [shownRows, target, reduceMotion]);

  // Slow turn: advance one rotation step on a timer; no timer when still.
  useEffect(() => {
    if (!spinning) return;
    const id = setInterval(() => setStep(s => (s + 1) % STEPS), 1000 / STEPS_PER_SECOND);
    return () => clearInterval(id);
  }, [spinning]);

  const lit = reduceMotion ? target : shownRows;
  const paths = useMemo(
    () => buildPaths(size, START_ROT + (step * 2 * Math.PI) / STEPS, lit),
    [size, step, lit],
  );

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? `Level progress ${Math.round(Math.min(Math.max(progress, 0), 1) * 100)} percent`}
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} pointerEvents="none">
        {!!paths.backOff && <Path d={paths.backOff} fill={c.orbOffBack} />}
        {!!paths.backLit && <Path d={paths.backLit} fill={c.orbOnBack} />}
        {!!paths.frontOff && <Path d={paths.frontOff} fill={c.orbOff} />}
        {!!paths.frontLit && <Path d={paths.frontLit} fill={c.orbOn} />}
      </Svg>
    </View>
  );
}
