/**
 * Body weight line chart. Drawn at the measured width so nothing stretches;
 * labels the first, last, lowest and highest values; a single weigh-in is one
 * labelled point in the middle.
 */

import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { makeStyles, space, useTheme } from '@/theme';

type Point = { label: string; value: number };

const H = 176;
const PAD_TOP = 34;
const PAD_BOTTOM = 34;
const PAD_X = 28;
const LABEL_H = 21; // numSm line height
const LABEL_GAP = 7;
const CHAR_W = 9.2; // mono 15 pt
const X_LABEL_W = 44;

function labelWidth(text: string) {
  return Math.ceil(text.length * CHAR_W) + 6;
}

export function WeightChart({ data, goal }: { data: Point[]; goal: number | null }) {
  const [width, setWidth] = useState(0);
  return (
    <View onLayout={e => setWidth(Math.round(e.nativeEvent.layout.width))}>
      {width > 0 && data.length > 0 ? <ChartBody data={data} goal={goal} width={width} /> : <View style={{ height: H }} />}
    </View>
  );
}

function ChartBody({ data, goal, width }: { data: Point[]; goal: number | null; width: number }) {
  const { c } = useTheme();
  const s = useStyles();
  const values = data.map(d => d.value);
  const lowV = Math.min(...values, ...(goal ? [goal] : []));
  const highV = Math.max(...values, ...(goal ? [goal] : []));
  const pad = Math.max(1, (highV - lowV) * 0.08);
  const lo = lowV - pad;
  const hi = highV + pad;
  const toY = (v: number) => PAD_TOP + (1 - (v - lo) / (hi - lo)) * (H - PAD_TOP - PAD_BOTTOM);
  const n = data.length;
  const toX = (i: number) => (n === 1 ? width / 2 : PAD_X + (i * (width - PAD_X * 2)) / (n - 1));
  const pts = data.map((d, i) => ({ x: toX(i), y: toY(d.value), ...d }));

  // Value labels: first, last, lowest, highest. Lowest goes under its point.
  let minI = 0;
  let maxI = 0;
  values.forEach((v, i) => { if (v < values[minI]) minI = i; if (v >= values[maxI]) maxI = i; });
  const wanted = [...new Set([n - 1, 0, maxI, minI])];
  const placed: { left: number; right: number; top: number; text: string }[] = [];
  for (const i of wanted) {
    const p = pts[i];
    const below = i === minI && i !== maxI && n > 1;
    const text = p.value.toFixed(1);
    const w = labelWidth(text);
    const left = Math.min(Math.max(p.x - w / 2, 0), width - w);
    const top = below ? p.y + LABEL_GAP : p.y - LABEL_GAP - LABEL_H;
    const clash = placed.some(o => left < o.right && left + w > o.left && Math.abs(o.top - top) < LABEL_H);
    if (!clash) placed.push({ left, right: left + w, top, text });
  }

  // X labels, thinned so they never overlap; the newest one always shows.
  const xLabels: { x: number; label: string; last: boolean }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const prev = xLabels[xLabels.length - 1];
    if (!prev || prev.x - pts[i].x >= X_LABEL_W) xLabels.push({ x: pts[i].x, label: pts[i].label, last: i === n - 1 });
  }

  const first = data[0].value;
  const last = data[n - 1].value;
  const summary = n === 1
    ? `Body weight chart, one weigh-in: ${last.toFixed(1)} pounds`
    : `Body weight chart, ${n} points from ${first.toFixed(1)} to ${last.toFixed(1)} pounds, lowest ${values[minI].toFixed(1)}, highest ${values[maxI].toFixed(1)}`;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${summary}${goal ? `, goal ${goal} pounds` : ''}`}>
      <View style={{ height: H }}>
        <Svg width={width} height={H} viewBox={`0 0 ${width} ${H}`}>
          {goal ? (
            <Line
              x1={0} x2={width} y1={toY(goal)} y2={toY(goal)}
              stroke={c.textMuted} strokeWidth={1} strokeDasharray="4 5"
            />
          ) : null}
          {n > 1 && (
            <Polyline
              points={pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
              fill="none" stroke={c.meterOn} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
            />
          )}
          {pts.map((p, i) => (
            <Circle
              key={i} cx={p.x} cy={p.y}
              r={i === n - 1 ? 5 : 3.5}
              fill={c.meterOn}
              stroke={c.panel}
              strokeWidth={i === n - 1 ? 2 : 0}
            />
          ))}
        </Svg>
        {placed.map(l => (
          <Txt
            key={`${l.left}-${l.top}`}
            variant="numSm"
            maxFontSizeMultiplier={1}
            style={[s.valueLabel, { left: l.left, top: l.top, width: l.right - l.left }]}
          >
            {l.text}
          </Txt>
        ))}
      </View>
      <View style={s.xAxis}>
        {xLabels.map(l => (
          <Txt
            key={`${l.x}`}
            variant="caption"
            tone={l.last ? 'text' : 'muted'}
            maxFontSizeMultiplier={1}
            style={[s.xLabel, { left: Math.min(Math.max(l.x - X_LABEL_W / 2, 0), width - X_LABEL_W) }]}
          >
            {l.label}
          </Txt>
        ))}
      </View>
      {goal ? (
        <View style={s.legend}>
          <Svg width={20} height={2}><Line x1={0} x2={20} y1={1} y2={1} stroke={c.textMuted} strokeWidth={1} strokeDasharray="4 3" /></Svg>
          <Txt variant="caption" tone="muted">Goal</Txt>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  valueLabel: { position: 'absolute', textAlign: 'center' },
  xAxis: { height: 20, marginTop: space.xs },
  xLabel: { position: 'absolute', top: 0, width: X_LABEL_W, textAlign: 'center' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm },
}));
