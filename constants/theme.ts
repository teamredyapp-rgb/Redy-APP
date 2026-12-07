/**
 * theme.ts — shared design tokens.
 *
 * New screens (Friends, Link Up, Wrapped) use these; older screens can move
 * over as they're touched (see the design audit). Rules of thumb:
 *   • spacing comes from `space` (4-pt grid), never one-off numbers
 *   • text on the dark background never goes below 45% white
 *   • one section label style, one card style
 */

import type { TextStyle, ViewStyle } from 'react-native';

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 } as const;

export const color = {
  bg:        '#0a0f1e',
  card:      'rgba(0,0,0,0.45)',
  cardHi:    'rgba(255,255,255,0.05)',
  border:    'rgba(255,255,255,0.10)',
  text:      '#ffffff',
  textSoft:  'rgba(255,255,255,0.72)',
  textMuted: 'rgba(255,255,255,0.50)',
  blue:      '#4a90e2',
  green:     '#3ecf8e',
  orange:    '#ff9500',
  red:       '#ff6b6b',
  gold:      '#ffd60a',
} as const;

export const type = {
  display:   { fontSize: 34, fontWeight: '900', letterSpacing: -0.8, color: color.text },
  title:     { fontSize: 28, fontWeight: '800', letterSpacing: -0.3, color: color.text },
  heading:   { fontSize: 20, fontWeight: '800', color: color.text },
  bodyStrong:{ fontSize: 15, fontWeight: '700', color: color.text },
  body:      { fontSize: 15, lineHeight: 21, color: color.textSoft },
  secondary: { fontSize: 13, lineHeight: 18, color: color.textMuted },
  label:     { fontSize: 11, fontWeight: '800', letterSpacing: 1.4, color: color.textMuted },
} satisfies Record<string, TextStyle>;

export const card: ViewStyle = {
  backgroundColor: color.card,
  borderRadius: radius.lg,
  borderWidth: 1,
  borderColor: color.border,
  padding: space.lg,
};

/** Screen padding + room for the floating tab bar. */
export const screen = { padX: space.xl, bottomPad: 130 } as const;
