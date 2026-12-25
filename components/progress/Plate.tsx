/**
 * A badge as a gym plate with the number you have to hit on it. Earned ones are
 * solid metal; around the others a ring shows how far along you are.
 */

import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Icon, PressableScale, Txt } from '@/components/ui';
import { Big, statusColor } from '@/components/ui/figures';
import type { BadgeState, UserStats } from '@/lib/achievements';
import { useTheme } from '@/theme';
import { METAL, badgeIcon, badgeShare, metalFill, plateNumber, progressText } from './badges';

const SIZE = 88;
const RING = 6;
const INK = '#140C05';
const EMPTY = '#2A2A30';

/** Short numbers are written larger. */
const numberSize = (text: string) => (/^\d$/.test(text) ? 32 : /^\d\d$/.test(text) ? 30 : 26);

export function Plate({ badge, stats, size = SIZE }: { badge: BadgeState; stats: UserStats; size?: number }) {
  const { c } = useTheme();
  const k = size / SIZE;
  const text = plateNumber(badge);
  const round = { width: size, height: size, borderRadius: size / 2 };
  const inside = (
    <>
      <Icon name={badgeIcon(badge)} size={20 * k} color={badge.unlocked ? INK : c.textMuted} />
      <Big size={numberSize(text) * k} black={badge.unlocked} color={badge.unlocked ? INK : '#DADAE0'} maxFontSizeMultiplier={1} >{text}</Big>
    </>
  );
  if (badge.unlocked) {
    return (
      <View
        style={[round, styles.middle, {
          backgroundImage: metalFill(badge.tier),
          boxShadow: `inset 0px 1.5px 0px rgba(255,255,255,0.7), inset 0px -2px 3px rgba(0,0,0,0.35), 0px 0px 0px 3px ${c.bg}, 0px 0px 0px 4.5px #34343A`,
        }]}
      >
        <View style={[styles.middle, styles.dish, { width: size - 16 * k, height: size - 16 * k, borderRadius: size / 2 }]}>{inside}</View>
      </View>
    );
  }
  const share = badgeShare(badge, stats);
  const r = (SIZE - RING) / 2;
  const around = 2 * Math.PI * r;
  return (
    <View style={[round, styles.middle]}>
      <Svg width={size} height={size} viewBox={`0 0 ${SIZE} ${SIZE}`} style={StyleSheet.absoluteFill}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={r} fill="#0D0D10" stroke={EMPTY} strokeWidth={RING} />
        {share > 0 && (
          <Circle
            cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" stroke={statusColor(c, share)} strokeWidth={RING}
            strokeDasharray={`${share * around} ${around}`} transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        )}
      </Svg>
      {inside}
    </View>
  );
}

/** Three plates to a row, with what they are called and how far along they are. */
export function PlateGrid({ badges, stats, columns = 3, gap = 17, onOpen }: {
  badges: readonly BadgeState[]; stats: UserStats; columns?: number; gap?: number; onOpen?: (b: BadgeState) => void;
}) {
  const rows: BadgeState[][] = [];
  for (let i = 0; i < badges.length; i += columns) rows.push(badges.slice(i, i + columns));
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 10 }}>
          {Array.from({ length: columns }, (_, i) => {
            const b = row[i];
            if (!b) return <View key={i} style={{ flex: 1 }} />;
            const under = b.unlocked ? b.tier : progressText(b, stats);
            const cell = (
              <>
                <View style={{ marginBottom: 8 }}><Plate badge={b} stats={stats} /></View>
                <Txt variant="subStrong" maxFontSizeMultiplier={1.3} style={[styles.name, { lineHeight: 18 }]}>{b.name}</Txt>
                <Txt variant="caption" tone="muted" maxFontSizeMultiplier={1.3} style={[styles.name, { marginTop: 2 }, b.unlocked && { color: METAL[b.tier][1] }]}>{under}</Txt>
              </>
            );
            return onOpen ? (
              <PressableScale
                key={b.id}
                haptic="light"
                onPress={() => onOpen(b)}
                accessibilityLabel={`${b.name}, ${b.unlocked ? `${b.tier}, earned` : `${b.tier}, ${under}`}`}
                accessibilityHint="Shows the badge"
                style={styles.cell}
              >
                {cell}
              </PressableScale>
            ) : <View key={b.id} style={styles.cell}>{cell}</View>;
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center' },
  dish: { backgroundColor: 'rgba(255,255,255,0.10)', boxShadow: 'inset 0px 0px 0px 1.5px rgba(0,0,0,0.28), 0px 0px 0px 1px rgba(255,255,255,0.35)' },
  cell: { flex: 1, alignItems: 'center' },
  name: { textAlign: 'center' },
});
