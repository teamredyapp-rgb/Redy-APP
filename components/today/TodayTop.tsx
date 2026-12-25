/** The top of Today: the day, your level, and three numbers at a glance. */

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { PressableScale, Txt } from '@/components/ui';
import { Big, Unit } from '@/components/ui/figures';
import { layout, makeStyles, space, useTheme } from '@/theme';

const RING = 44;
const RING_STROKE = 4;
const RING_R = (RING - RING_STROKE) / 2;
const RING_LEN = 2 * Math.PI * RING_R;

/** Your level, with a violet ring for how far through it you are. */
function LevelRing({ level, progress }: { level: number; progress: number }) {
  const { c } = useTheme();
  const share = Math.min(Math.max(progress || 0, 0), 1);
  return (
    <View style={{ width: RING, height: RING, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
        <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke="#2A2A30" strokeWidth={RING_STROKE} fill="none" />
        {share > 0 && (
          <Circle
            cx={RING / 2} cy={RING / 2} r={RING_R}
            stroke={c.violet} strokeWidth={RING_STROKE} fill="none"
            strokeDasharray={`${RING_LEN * share} ${RING_LEN}`}
            transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
          />
        )}
      </Svg>
      <Big size={level > 99 ? 16 : 20} black maxFontSizeMultiplier={1}>{level}</Big>
    </View>
  );
}

export function TodayHeader({ level, progress, xpLeft, totalXP, onAccount }: {
  level: number; progress: number; xpLeft: number; totalXP: number; onAccount: () => void;
}) {
  const s = useStyles();
  const now = new Date();
  const xp = totalXP === 0 ? '0 XP so far' : `${xpLeft.toLocaleString()} XP to ${level + 1}`;
  return (
    <View style={s.header}>
      <Big size={34} black accessibilityRole="header" numberOfLines={1} style={s.day}>
        {now.toLocaleDateString('en-US', { weekday: 'long' })}
        <Unit> {now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</Unit>
      </Big>
      <PressableScale
        onPress={onAccount}
        haptic="light"
        accessibilityLabel="Account"
        accessibilityValue={{ text: `Level ${level}, ${xp}` }}
        style={s.level}
      >
        <View style={{ alignItems: 'flex-end' }}>
          <Txt variant="subStrong" maxFontSizeMultiplier={1.3} style={{ lineHeight: 18 }}>Level {level}</Txt>
          <Txt variant="caption" tone="muted" maxFontSizeMultiplier={1.3} style={{ lineHeight: 16 }}>{xp}</Txt>
        </View>
        <LevelRing level={level} progress={progress} />
      </PressableScale>
    </View>
  );
}

export interface Glance {
  value: string;
  unit?: string;
  color?: string;
  /** One or two short lines under the number. */
  lines: { text: string; color?: string }[];
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint: string;
}

/** Three numbers side by side, with hairlines between them. */
export function GlanceRow({ items }: { items: readonly [Glance, Glance, Glance] }) {
  const s = useStyles();
  return (
    <View style={s.glance}>
      {items.map((g, i): ReactNode => (
        <PressableScale
          key={i}
          onPress={g.onPress}
          haptic="select"
          accessibilityLabel={g.accessibilityLabel}
          accessibilityHint={g.accessibilityHint}
          style={[s.cell, { flex: i === 1 ? 1.15 : 1 }, i === 0 ? { paddingLeft: 0 } : s.cellLine]}
        >
          <Big size={28} color={g.color} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {g.value}{!!g.unit && <Unit size={13}>{g.unit}</Unit>}
          </Big>
          <View style={{ marginTop: 4 }}>
            {g.lines.map(l => (
              <Txt key={l.text} variant="caption" tone="muted" maxFontSizeMultiplier={1.4} style={[{ lineHeight: 16 }, !!l.color && { color: l.color }]}>{l.text}</Txt>
            ))}
          </View>
        </PressableScale>
      ))}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  header: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.md, rowGap: 6,
    paddingTop: 2, paddingBottom: 10, paddingHorizontal: layout.screenPad,
  },
  day: { flexShrink: 1 },
  level: { flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 'auto', minHeight: RING },
  glance: { flexDirection: 'row', paddingHorizontal: layout.screenPad, paddingTop: 2, paddingBottom: space.md },
  cell: { paddingHorizontal: 10, minHeight: 44 },
  cellLine: { borderLeftWidth: 1, borderLeftColor: c.meterOff },
}));
