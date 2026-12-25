/**
 * Walkout's own line icons, drawn on a 24 by 24 grid. They answer to the same names as
 * Ionicons, so a screen asks for "trash-outline" either way. A name with no drawing here
 * comes from Ionicons.
 */

import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** A circle as a path, so every icon is one string. */
const ring = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

const HEART = 'M12 20S4 15.2 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15.2 12 20 12 20Z';

const LINES: Partial<Record<IconName, string>> = {
  'chevron-back': 'M15 5 8 12l7 7',
  'chevron-forward': 'm9 5 7 7-7 7',
  'chevron-down': 'm5 9 7 7 7-7',
  'chevron-up': 'm5 15 7-7 7 7',
  close: 'M6 6l12 12M18 6 6 18',
  add: 'M12 5v14M5 12h14',
  remove: 'M5 12h14',
  checkmark: 'm5 12.5 4.5 4.5L19 7.5',
  'search-outline': `${ring(11, 11, 6.5)}M16 16l4.5 4.5`,
  'person-add-outline': `${ring(9, 8, 3.5)}M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M19 7v6M16 10h6`,
  'people-outline': `${ring(8.5, 8.5, 3.2)}M2.5 19.5c.6-3.4 3-5 6-5s5.4 1.6 6 5M15.5 5.6a3.2 3.2 0 0 1 0 5.8M18 14.9c1.9.7 3.1 2.2 3.5 4.6`,
  'swap-horizontal-outline': 'M4 8h14l-3-3M20 16H6l3 3',
  'create-outline': 'M4 20h4L19 9l-4-4L4 16Z',
  'barcode-outline': 'M4 6v12M8 6v12M11 6v12M15 6v12M17.5 6v12M20.5 6v12',
  'camera-outline': `M4 8h3l2-2.5h6L17 8h3v11H4Z${ring(12, 13, 3.4)}`,
  'calendar-outline': 'M4 6h16v14H4ZM4 10.5h16M8 3.5v4M16 3.5v4',
  'trash-outline': 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  'share-outline': 'M12 15V4M8 7.5 12 3.5l4 4M5 12v8h14v-8',
  'heart-outline': HEART,
  heart: HEART,
  'eye-outline': `M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z${ring(12, 12, 2.8)}`,
  'mail-outline': 'M3.5 6h17v12.5h-17ZM4 7l8 6 8-6',
  'flag-outline': 'M6 21V4h12l-2.5 4L18 12H6',
  'trending-up-outline': 'm4 16 5.5-5.5 4 4L20 8M15 8h5v5',
  'copy-outline': 'M8 8h11v12H8ZM5 16V4h11',
  'ban-outline': `${ring(12, 12, 8.5)}M6 6l12 12`,
  'arrow-forward': 'M4 12h15M13 6l6 6-6 6',
  'flash-outline': 'M13 3 5 13.5h6L10 21l8-10.5h-6Z',
  'bookmark-outline': 'M7 4h10v16l-5-4-5 4Z',
  'moon-outline': 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z',
  'flame-outline': 'M12 3c.8 3.6 5.5 5.3 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.2 1.2-3.6 2.3-4.5.3 1.5 1.2 2.3 2 2.3C11.5 8.8 10.8 6 12 3Z',
  'barbell-outline': 'M2.5 10.5v3M5.5 7v10M18.5 7v10M21.5 10.5v3M5.5 12h13',
  'walk-outline': 'M3 16.5V8.5l3 1.5 3-2.5 4 5 5.5 1.7c1.5.5 2.5 1 2.5 2.3ZM3 19.5h18',
  'restaurant-outline': 'M5.5 3v5.5a3 3 0 0 0 6 0V3M8.5 3v18M18 21V3c-1.8.5-3 3-3 6.5V14h3',
  'scale-outline': 'M4 5h16v15H4ZM8 10a5.2 5.2 0 0 1 8 0l-2.5 2h-3ZM12 12l1.5-3',
  'trophy-outline': 'M7.5 4h9v5a4.5 4.5 0 0 1-9 0ZM7.5 6H4.5c0 3 1.2 4.5 3.2 5M16.5 6h3c0 3-1.2 4.5-3.2 5M12 13.5V18M8.5 20.5h7',
  'nutrition-outline': 'M12 3.5c3.5 0 6 5 6 9.2a6 6 0 0 1-12 0c0-4.2 2.5-9.2 6-9.2Z',
  'lock-closed-outline': 'M6 11h12v9H6ZM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  'key-outline': `${ring(8, 15.5, 4)}M11 12.5l8.5-8.5M16 7.5l3 3`,
  'ribbon-outline': 'M4 18h16M4.5 15 3.5 7l5 3.5L12 5l3.5 5.5 5-3.5-1 8Z',
  'locate-outline': `${ring(12, 12, 8.5)}${ring(12, 12, 4.2)}${ring(12, 12, 0.6)}`,
};

/** Solid shapes: no line around them. */
const SOLID: Partial<Record<IconName, string>> = {
  play: 'M5.45 4.55 19.64 12.73 5.45 20.91Z',
  'ellipsis-horizontal': `${ring(5, 12, 1.7)}${ring(12, 12, 1.7)}${ring(19, 12, 1.7)}`,
};

export function Icon({ name, size = 22, color, style }: { name: IconName; size?: number; color: string; style?: StyleProp<ViewStyle> }) {
  const line = LINES[name];
  const solid = SOLID[name];
  return (
    <View pointerEvents="none" style={[{ justifyContent: 'center' }, style]}>
      {line || solid ? (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          {solid
            ? <Path d={solid} fill={color} />
            : <Path d={line} fill={name === 'heart' ? color : 'none'} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
        </Svg>
      ) : <Ionicons name={name} size={size} color={color} />}
    </View>
  );
}
