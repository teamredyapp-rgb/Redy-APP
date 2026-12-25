/**
 * Two rings through each other: you in lime, your partner in violet. Dashed, with a
 * plus in it, while nobody is there yet. Drawn on the 393-wide box of a StagePage.
 */

import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Big } from '@/components/ui/figures';
import { useTheme } from '@/theme';

const MIDDLE = 196.5;
const DASHES = 14;
const WORD_BOX = 140;

export function Rings({ top, r, thick, open }: { top: number; r: number; thick: number; open?: boolean }) {
  const { c } = useTheme();
  const y = r + thick / 2 + 6;
  const apart = r * 1.24;
  const left = MIDDLE - apart / 2;
  const right = MIDDLE + apart / 2;
  /** Where the rings cross, on the violet one. */
  const cross = Math.PI - Math.acos(apart / 2 / r);
  const reach = (thick / 2 + 9) / r / Math.sin(2 * Math.acos(apart / 2 / r)) + 0.06;
  const at = (a: number) => `${right + r * Math.cos(a)} ${y + r * Math.sin(a)}`;
  const arc = (half: number) => `M${at(cross - half)}A${r} ${r} 0 0 1 ${at(cross + half)}`;
  const dash = (2 * Math.PI * r) / DASHES;
  const side = r + 2.5;
  const size = Math.round(r * 0.37);

  const word = (x: number, text: string, colour: string) => (
    <View style={{ position: 'absolute', left: x - WORD_BOX / 2, width: WORD_BOX, top: 0, height: y * 2, alignItems: 'center', justifyContent: 'center' }}>
      <Big size={size} black color={colour} maxFontSizeMultiplier={1}>{text}</Big>
    </View>
  );

  return (
    <View style={{ position: 'absolute', top, left: 0, width: MIDDLE * 2, height: y * 2 }}>
      <Svg width={MIDDLE * 2} height={y * 2} viewBox={`0 0 ${MIDDLE * 2} ${y * 2}`}>
        <Circle
          cx={right} cy={y} r={r} fill="none" stroke={c.violet} strokeWidth={thick}
          {...(open && { strokeDasharray: `${dash * 0.58} ${dash * 0.42}`, opacity: 0.8 })}
        />
        <Circle cx={left} cy={y} r={r} fill={open ? '#000000' : 'none'} stroke="#000000" strokeWidth={thick + 10} />
        <Circle cx={left} cy={y} r={r} fill="none" stroke={c.accent} strokeWidth={thick} />
        {/* At one of the two crossings the violet ring comes back over the lime one */}
        {!open && <Path d={arc(reach)} fill="none" stroke="#000000" strokeWidth={thick + 10} />}
        {!open && <Path d={arc(reach + 0.05)} fill="none" stroke={c.violet} strokeWidth={thick} />}
        {open && <Path d={`M${MIDDLE + side} ${y - 15}v30M${MIDDLE + side - 15} ${y}h30`} stroke={c.violet} strokeWidth={7} strokeLinecap="round" />}
      </Svg>
      {word(open ? left : MIDDLE - side, 'You', c.accent)}
      {!open && word(MIDDLE + side, 'Them', c.violet)}
    </View>
  );
}
