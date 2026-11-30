import Svg, { Circle, Rect } from 'react-native-svg';
import { MUSCLE_COLOR } from '@/constants/exercises';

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

export function MiniBody({ muscle, size = 'small' }: Props) {
  const color = MUSCLE_COLOR[muscle] ?? '#4a90e2';
  const hl    = new Set(HIGHLIGHTS[muscle] ?? []);
  const hit   = (parts: string[]) =>
    parts.some(p => hl.has(p)) ? color + 'bb' : 'rgba(255,255,255,0.10)';

  if (size === 'large') {
    return (
      <Svg width={90} height={124} viewBox="0 0 38 52">
        <Circle cx={19} cy={5.5} r={4.5} fill="rgba(255,255,255,0.22)" />
        <Rect x={16.5} y={9}  width={5}   height={3.5} fill="rgba(255,255,255,0.14)" />
        <Rect x={4}    y={13} width={6.5} height={13}  rx={3} fill={hit(['arms', 'shoulders'])} />
        <Rect x={27.5} y={13} width={6.5} height={13}  rx={3} fill={hit(['arms', 'shoulders'])} />
        <Rect x={12}   y={12} width={14}  height={18}  rx={2.5} fill={hit(['torso', 'core'])} />
        <Rect x={12}   y={31} width={6}   height={19}  rx={3} fill={hit(['legs'])} />
        <Rect x={20}   y={31} width={6}   height={19}  rx={3} fill={hit(['legs'])} />
      </Svg>
    );
  }

  return (
    <Svg width={38} height={52} viewBox="0 0 38 52">
      <Circle cx={19} cy={5.5} r={4.5} fill="rgba(255,255,255,0.18)" />
      <Rect x={16.5} y={9}  width={5}   height={3.5} fill="rgba(255,255,255,0.12)" />
      <Rect x={4}    y={13} width={6.5} height={13}  rx={3} fill={hit(['arms', 'shoulders'])} />
      <Rect x={27.5} y={13} width={6.5} height={13}  rx={3} fill={hit(['arms', 'shoulders'])} />
      <Rect x={12}   y={12} width={14}  height={18}  rx={2.5} fill={hit(['torso', 'core'])} />
      <Rect x={12}   y={31} width={6}   height={19}  rx={3} fill={hit(['legs'])} />
      <Rect x={20}   y={31} width={6}   height={19}  rx={3} fill={hit(['legs'])} />
    </Svg>
  );
}
