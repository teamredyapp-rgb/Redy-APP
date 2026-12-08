/**
 * Volt design tokens: colour, type, spacing, shape and touch sizes.
 * Screens read colours through `useTheme()` / `makeStyles()` (theme/index.ts)
 * so every screen works in dark (the primary look) and light.
 */

import { Platform, type TextStyle } from 'react-native';

export type Scheme = 'dark' | 'light';

export interface Palette {
  /** Screen background. */
  bg: string;
  /** Grouped content (panels, sheets). */
  panel: string;
  /** A control or row sitting on a panel. */
  panelHi: string;
  /** Hairline dividers. */
  line: string;
  /** Outlines of controls. */
  border: string;
  text: string;
  textMuted: string;
  /** Fill of the one primary action and of selected states. */
  accent: string;
  /** Text and icons on top of `accent`. */
  onAccent: string;
  /** Outline of an accent-filled control (only visible in light mode). */
  accentBorder: string;
  /** Accent used as a foreground: icons, labels, links. */
  accentFg: string;
  meterOn: string;
  meterOff: string;
  /** Orb dots: lit front/back, unlit front/back. */
  orbOn: string;
  orbOnBack: string;
  orbOff: string;
  orbOffBack: string;
  danger: string;
  warn: string;
  scrim: string;
}

export const palettes: Record<Scheme, Palette> = {
  dark: {
    bg: '#000000',
    panel: '#121212',
    panelHi: '#1C1C1C',
    line: 'rgba(255,255,255,0.13)',
    border: '#666660',
    text: '#F4F4F0',
    textMuted: '#9A9A94',
    accent: '#C6FF3D',
    onAccent: '#0A0A0A',
    accentBorder: '#C6FF3D',
    accentFg: '#C6FF3D',
    meterOn: '#C6FF3D',
    meterOff: 'rgba(255,255,255,0.15)',
    orbOn: '#C6FF3D',
    orbOnBack: '#4E6518',
    orbOff: '#5A5A5A',
    orbOffBack: '#2A2A2A',
    danger: '#FF6B5E',
    warn: '#FFB23D',
    scrim: 'rgba(0,0,0,0.62)',
  },
  light: {
    bg: '#F4F4F0',
    panel: '#FFFFFF',
    panelHi: '#ECECE7',
    line: '#E2E2DC',
    border: '#8A8A84',
    text: '#0A0A0A',
    textMuted: '#5A5A55',
    accent: '#C6FF3D',
    onAccent: '#0A0A0A',
    accentBorder: '#0A0A0A',
    accentFg: '#3F5C00',
    meterOn: '#0A0A0A',
    meterOff: '#DCDCD5',
    orbOn: '#0A0A0A',
    orbOnBack: '#8C8C86',
    orbOff: '#B4B4AD',
    orbOffBack: '#DCDCD5',
    danger: '#B3261E',
    warn: '#8A5A00',
    scrim: 'rgba(0,0,0,0.42)',
  },
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;

export const radius = { sm: 10, md: 14, lg: 18, pill: 999 } as const;

/** Smallest touch target: 44 pt on iOS, 48 dp on Android. */
export const minHit = Platform.OS === 'android' ? 48 : 44;

export const layout = {
  screenPad: space.xl,
  /** Height of the floating tab bar. */
  tabRow: 64,
  buttonLg: 54,
  buttonMd: 48,
  row: 56,
} as const;

export const font = {
  regular: 'RedHatDisplay_400Regular',
  medium: 'RedHatDisplay_500Medium',
  semibold: 'RedHatDisplay_600SemiBold',
  bold: 'RedHatDisplay_700Bold',
  mono: 'RedHatMono_400Regular',
  monoMedium: 'RedHatMono_500Medium',
} as const;

/**
 * Type scale. Reading text is 17 (the iOS body size); nothing a person needs to
 * read is below 13. Numbers use the mono family so digits don't jump as they change.
 */
export const type = {
  display: { fontFamily: font.semibold, fontSize: 34, lineHeight: 40, letterSpacing: -0.6 },
  title: { fontFamily: font.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.2 },
  heading: { fontFamily: font.semibold, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: font.regular, fontSize: 17, lineHeight: 24 },
  bodyStrong: { fontFamily: font.semibold, fontSize: 17, lineHeight: 24 },
  sub: { fontFamily: font.regular, fontSize: 15, lineHeight: 21 },
  subStrong: { fontFamily: font.semibold, fontSize: 15, lineHeight: 21 },
  caption: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  // Same family as the body, sentence case, no added spacing: a mono all-caps label reads as template chrome
  label: { fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  num: { fontFamily: font.monoMedium, fontSize: 17, lineHeight: 24 },
  numSm: { fontFamily: font.mono, fontSize: 15, lineHeight: 21 },
  numLg: { fontFamily: font.monoMedium, fontSize: 24, lineHeight: 30 },
  numXl: { fontFamily: font.monoMedium, fontSize: 40, lineHeight: 46, letterSpacing: -0.5 },
  tab: { fontFamily: font.medium, fontSize: 11, lineHeight: 14 },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;
