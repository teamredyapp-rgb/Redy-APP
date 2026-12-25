/**
 * Body weight as one line, with the goal as a dashed one. Drawn at the measured
 * width so nothing stretches. Only the first and the newest weight are written out;
 * a single weigh-in is one point in the middle.
 */

import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { makeStyles, useTheme } from '@/theme';

type Point = { label: string; value: number };

const H = 300;
/** Where the goal line sits, the highest a weight can sit under its own label, and the ground. */
const GOAL_TOP = 25;
const LINE_TOP = 62;
const GROUND = 256;
/** The first point stands a little in from the left; the last leaves room for its label. */
const FROM_LEFT = 20;
const FROM_RIGHT = 43;
/** The lightest weight still stands this far above the ground, as a share of the whole range. */
const FOOT = 0.16;
const TEXT_H = 20;
const NOW_SIZE = 28;
const NOW_W = 110;

export function WeightChart({ data, goal, unit }: { data: Point[]; goal: number | null; unit: string }) {
  const [width, setWidth] = useState(0);
  return (
    <View onLayout={e => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ height: H }}>
      {width > 0 && data.length > 0 && <ChartBody data={data} goal={goal} unit={unit} width={width} />}
    </View>
  );
}

function ChartBody({ data, goal, unit, width }: { data: Point[]; goal: number | null; unit: string; width: number }) {
  const { c } = useTheme();
  const s = useStyles();
  const n = data.length;
  const values = data.map(d => d.value);
  const heaviest = Math.max(...values);
  const lightest = Math.min(...values, goal ?? Infinity);
  // A goal above every weight is the top of the chart; otherwise the heaviest weight is, with room for its label
  const goalOnTop = goal !== null && goal > heaviest;
  const top = goalOnTop ? goal : heaviest;
  const topY = goalOnTop ? GOAL_TOP : LINE_TOP;
  const range = Math.max(top - lightest, 1);
  const toY = (v: number) => topY + ((top - v) / (range * (1 + FOOT))) * (GROUND - topY);
  const toX = (i: number) => (n === 1 ? width / 2 : FROM_LEFT + (i * (width - FROM_LEFT - FROM_RIGHT)) / (n - 1));
  const pts = data.map((d, i) => ({ x: toX(i), y: toY(d.value), ...d }));
  const first = pts[0];
  const last = pts[n - 1];
  const line = pts.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L');

  // The names of the days, thinned so they never overlap; the newest one always shows
  const xLabels: { x: number; w: number; label: string; last: boolean }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const next = xLabels[xLabels.length - 1];
    const w = data[i].label.length * 9 + 10;
    if (!next || next.x - pts[i].x >= (next.w + w) / 2) xLabels.push({ x: pts[i].x, w, label: data[i].label, last: i === n - 1 });
  }

  const goalY = goal === null ? null : toY(goal);
  // The newest weight is written above its point, unless the goal line runs through there
  const nowBelow = goalY !== null && goalY < last.y - 8 && goalY > last.y - 18 - NOW_SIZE;
  const firstTop = first.y - 15 - TEXT_H + 4;
  const goalBelow = goalY !== null && n > 1 && Math.abs(goalY - 9 - TEXT_H + 4 - firstTop) < TEXT_H;
  const summary = n === 1
    ? `Body weight, one weigh-in: ${last.value.toFixed(1)} ${unit}`
    : `Body weight, from ${first.value.toFixed(1)} to ${last.value.toFixed(1)} ${unit}`;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${summary}${goal === null ? '' : `, goal ${goal} ${unit}`}`}>
      <Svg width={width} height={H} viewBox={`0 0 ${width} ${H}`}>
        {goalY !== null && <Line x1={0} x2={width} y1={goalY} y2={goalY} stroke={c.violet} strokeWidth={2} strokeDasharray="6 6" />}
        <Line x1={0} x2={width} y1={GROUND} y2={GROUND} stroke={c.meterOff} strokeWidth={1} />
        {n > 1 && (
          <>
            <Path d={`M${first.x} ${GROUND}L${line}L${last.x} ${GROUND}Z`} fill={c.accent} opacity={0.13} />
            <Path d={`M${line}`} fill="none" stroke={c.accent} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        {pts.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={i === n - 1 ? 8 : 5} fill={c.accent} stroke={c.bg} strokeWidth={3} />)}
      </Svg>

      {goalY !== null && (
        <Txt variant="numSm" tone="violet" maxFontSizeMultiplier={1} style={[s.label, { left: 0, top: goalBelow ? goalY + 5 : goalY - 9 - TEXT_H + 4 }]}>
          Goal {goal}
        </Txt>
      )}
      {n > 1 && (
        <Txt variant="numSm" tone="soft" maxFontSizeMultiplier={1} style={[s.label, { left: 4, top: firstTop }]}>{first.value.toFixed(1)}</Txt>
      )}
      <View style={[s.now, { left: Math.min(last.x - NOW_W / 2, width - NOW_W + 12), top: nowBelow ? last.y + 16 : last.y - 18 - NOW_SIZE * 0.86 }]}>
        <Big size={NOW_SIZE} color={c.accent} numberOfLines={1} maxFontSizeMultiplier={1}>{last.value.toFixed(1)}</Big>
      </View>
      {xLabels.map(l => (
        <Txt
          key={l.x}
          variant="numSm"
          tone={l.last ? 'text' : 'muted'}
          maxFontSizeMultiplier={1}
          numberOfLines={1}
          style={[s.label, s.day, { width: l.w, left: Math.max(l.x - l.w / 2, -5) }]}
        >
          {l.label}
        </Txt>
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  label: { position: 'absolute' },
  day: { top: 271, textAlign: 'center' },
  now: { position: 'absolute', width: NOW_W, alignItems: 'center' },
}));
