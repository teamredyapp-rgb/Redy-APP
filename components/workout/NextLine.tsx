import { Text } from 'react-native';

import { Txt } from '@/components/ui';
import { font, useTheme } from '@/theme';

export interface NextUp { name: string; weight: string; reps: string }

/** "Next: Incline Dumbbell Press, 60 lb × 8 reps". */
export function NextLine({ next, size = 15 }: { next: NextUp | null; size?: number }) {
  const { c } = useTheme();
  const text = { fontSize: size, lineHeight: Math.round(size * 1.35) };
  if (!next) return <Txt variant="sub" tone="soft" style={text}>This is your last lift.</Txt>;
  const numbers = [
    parseFloat(next.weight) > 0 && `${next.weight} lb`,
    parseInt(next.reps, 10) > 0 && `${next.reps} ${next.reps === '1' ? 'rep' : 'reps'}`,
  ].filter(Boolean).join(' × ');
  return (
    <Txt variant="sub" tone="soft" style={text}>
      Next: <Text style={{ fontFamily: font.bold, color: c.text }}>{next.name}</Text>{numbers ? `, ${numbers}` : ''}
    </Txt>
  );
}
