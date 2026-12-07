import { View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';

import { useTheme } from '@/theme';

/** Which simple body parts light up for each muscle group. */
const HIGHLIGHTS: Record<string, string[]> = {
  Chest:     ['torso'],
  Back:      ['torso'],
  Shoulders: ['shoulders'],
  Arms:      ['arms'],
  Legs:      ['legs'],
  Core:      ['core'],
};

interface Props {
  muscle: string;
  size?: 'small' | 'large';
}

/** A small body figure with the worked muscle group lit in the meter colour. */
export function MiniBody({ muscle, size = 'small' }: Props) {
  const { c } = useTheme();
  const hl = new Set(HIGHLIGHTS[muscle] ?? []);
  const fill = (parts: string[]) => (parts.some(p => hl.has(p)) ? c.meterOn : c.meterOff);
  const [w, h] = size === 'large' ? [90, 124] : [38, 52];

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Body diagram, ${muscle.toLowerCase()} highlighted`}>
      <Svg width={w} height={h} viewBox="0 0 38 52">
        <Circle cx={19} cy={5.5} r={4.5} fill={c.meterOff} />
        <Rect x={16.5} y={9}  width={5}   height={3.5} fill={c.meterOff} />
        <Rect x={4}    y={13} width={6.5} height={13}  rx={3} fill={fill(['arms', 'shoulders'])} />
        <Rect x={27.5} y={13} width={6.5} height={13}  rx={3} fill={fill(['arms', 'shoulders'])} />
        <Rect x={12}   y={12} width={14}  height={18}  rx={2.5} fill={fill(['torso', 'core'])} />
        <Rect x={12}   y={31} width={6}   height={19}  rx={3} fill={fill(['legs'])} />
        <Rect x={20}   y={31} width={6}   height={19}  rx={3} fill={fill(['legs'])} />
      </Svg>
    </View>
  );
}
