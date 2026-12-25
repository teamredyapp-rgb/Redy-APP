/**
 * Walkout design tokens: colour, type, spacing, shape and touch sizes.
 * Screens read colours through `useTheme()` / `makeStyles()` (theme/index.ts).
 */

import { Platform, type TextStyle } from 'react-native';

export type Scheme = 'dark' | 'light';

export interface Palette {
  /** Screen background. */
  bg: string;
  /** Cards. */
  panel: string;
  /** Light along the top of a card and a faint line around it (a boxShadow). */
  panelEdge: string;
  /** Bottom sheets. */
  sheet: string;
  /** The same light along the top of a sheet, with the shadow it throws (a boxShadow). */
  sheetEdge: string;
  /** A round button, a filled button or a row sitting on a card. */
  panelHi: string;
  /** Outline of anything filled with `panelHi` or `field`. */
  panelHiBorder: string;
  /** Text fields and the track of a segmented control. */
  field: string;
  /** Hairline dividers. */
  line: string;
  /** Outline of a control with no fill. */
  border: string;
  text: string;
  /** Text one step quieter than `text`: chips, units, notes. */
  textSoft: string;
  textMuted: string;
  /** The next thing to do, and a job done. */
  accent: string;
  /** Text and icons on top of `accent`, `selected` and `violet`. */
  onAccent: string;
  /** Outline of an accent-filled control (only visible in light mode). */
  accentBorder: string;
  /** Shine, thickness and glow of the big lime button (a boxShadow). */
  accentGloss: string;
  /** Accent used as a foreground: icons, labels, links. */
  accentFg: string;
  /** The picked tab, chip or segment. */
  selected: string;
  /** People, XP, rest and the day on screen. */
  violet: string;
  /** Violet text that has to be read on a violet fill. */
  violetText: string;
  /** Fill of a violet button, darkest to lightest: card, round button, button, face. */
  violetPanel: string;
  violetPanelBorder: string;
  violetDeep: string;
  violetFill: string;
  violetFace: string;
  /** Behind your own initial, in lime. */
  accentFace: string;
  meterOn: string;
  meterOff: string;
  /** An empty cell you can tap. */
  cellOff: string;
  /** Orb dots: lit front/back, unlit front/back. */
  orbOn: string;
  orbOnBack: string;
  orbOff: string;
  orbOffBack: string;
  /** Over a target, tired, or cannot be undone. */
  danger: string;
  /** How close you are to a target: `danger`, `orange`, `warn`, `good`, then `accent` once it is hit. */
  orange: string;
  warn: string;
  good: string;
  /** Carbs, weight and warm-up sets. Protein is `violet`, fat is `orange`. */
  sky: string;
  scrim: string;
}

export const palettes: Record<Scheme, Palette> = {
  dark: {
    bg: '#000000',
    panel: '#0D0D10',
    panelEdge: 'inset 0px 1.5px 0px rgba(255,255,255,0.12), inset 0px 0px 0px 1px rgba(255,255,255,0.07)',
    sheet: '#101013',
    sheetEdge: 'inset 0px 1.5px 0px rgba(255,255,255,0.22), 0px -20px 50px rgba(0,0,0,0.6)',
    panelHi: '#17171B',
    panelHiBorder: '#2E2E34',
    field: '#121215',
    line: '#1D1D21',
    border: '#3A3A42',
    text: '#F4F4F0',
    textSoft: '#CFCFD6',
    textMuted: '#A3A3AB',
    accent: '#C6FF3D',
    onAccent: '#0A0A0A',
    accentBorder: '#C6FF3D',
    accentGloss: 'inset 0px 2px 0px rgba(255,255,255,0.55), inset 0px -3px 0px rgba(0,0,0,0.14), 0px 10px 26px -8px rgba(198,255,61,0.45)',
    accentFg: '#C6FF3D',
    selected: '#F4F4F0',
    violet: '#A48BFF',
    violetText: '#E2DAFF',
    violetPanel: '#110E1E',
    violetPanelBorder: '#2C2550',
    violetDeep: '#1A1530',
    violetFill: '#241C45',
    violetFace: '#3A2A78',
    accentFace: '#202B08',
    meterOn: '#C6FF3D',
    meterOff: '#26262B',
    cellOff: '#1C1C20',
    orbOn: '#C6FF3D',
    orbOnBack: '#4E6518',
    orbOff: '#5A5A5A',
    orbOffBack: '#2A2A2A',
    danger: '#FF6B57',
    orange: '#FF9F2E',
    warn: '#FFD84A',
    good: '#66E096',
    sky: '#74E4FF',
    scrim: 'rgba(0,0,0,0.70)',
  },
  // Not in use: every Walkout screen is drawn dark (see useTheme). These are the colours
  // from before Walkout, kept as a start for a light version.
  light: {
    bg: '#F4F4F0',
    panel: '#FFFFFF',
    panelEdge: 'inset 0px 0px 0px 1px rgba(10,10,10,0.08)',
    sheet: '#FFFFFF',
    sheetEdge: '0px -20px 50px rgba(0,0,0,0.2)',
    panelHi: '#ECECE7',
    panelHiBorder: '#D6D6CF',
    field: '#ECECE7',
    line: '#E2E2DC',
    border: '#8A8A84',
    text: '#0A0A0A',
    textSoft: '#3A3A36',
    textMuted: '#5A5A55',
    accent: '#C6FF3D',
    onAccent: '#0A0A0A',
    accentBorder: '#0A0A0A',
    accentGloss: 'inset 0px -3px 0px rgba(0,0,0,0.14)',
    accentFg: '#3F5C00',
    selected: '#C6FF3D',
    violet: '#A48BFF',
    violetText: '#33206E',
    violetPanel: '#F1EDFF',
    violetPanelBorder: '#D5CAFF',
    violetDeep: '#E6DFFF',
    violetFill: '#E6DFFF',
    violetFace: '#D5CAFF',
    accentFace: '#E9F7C8',
    meterOn: '#0A0A0A',
    meterOff: '#DCDCD5',
    cellOff: '#E4E4DE',
    orbOn: '#0A0A0A',
    orbOnBack: '#8C8C86',
    orbOff: '#B4B4AD',
    orbOffBack: '#DCDCD5',
    danger: '#B3261E',
    orange: '#A65300',
    warn: '#8A5A00',
    good: '#1D7A45',
    sky: '#0A6F8C',
    scrim: 'rgba(0,0,0,0.42)',
  },
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;

export const radius = {
  /** Segments and small tiles. */
  sm: 13,
  /** Fields and segmented tracks. */
  md: 16,
  /** Full-width buttons: the lime one, then the rest. */
  buttonLg: 20,
  button: 18,
  /** Cards. */
  lg: 24,
  sheet: 34,
  pill: 999,
} as const;

/** Smallest touch target: 44 pt on iOS, 48 dp on Android. */
export const minHit = Platform.OS === 'android' ? 48 : 44;

export const layout = {
  screenPad: 18,
  /** Space either side of a full-width button at the bottom, which sits a little wider than the text above it. */
  dockPad: 12,
  /** Height of the tab bar above the home indicator. */
  tabBar: 61,
  /** The lime button. Other full-width buttons are `button` high. */
  buttonLg: 64,
  button: 54,
  buttonMd: 48,
  field: 54,
  row: 60,
} as const;

export const font = {
  regular: 'Figtree_400Regular',
  semibold: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
  /** Titles and big numbers. Always in capitals. */
  display: 'BigShouldersDisplay_800ExtraBold',
  displayBlack: 'BigShouldersDisplay_900Black',
} as const;

/**
 * Big Shoulders is drawn with lines only 0.9 of the letter size apart. An iPhone cuts the top
 * off letters set that tightly, so the line stays at the font's own height (1.2) here and
 * `tight` below takes the difference back from the space around the text.
 */
const big = (fontFamily: string, fontSize: number) =>
  ({ fontFamily, fontSize, lineHeight: Math.ceil(fontSize * 1.2), letterSpacing: 0.2 }) satisfies TextStyle;

/**
 * Type scale. Titles and figures are Big Shoulders, everything you read is Figtree.
 * Nothing a person needs to read is below 13.
 */
export const type = {
  /** A tab's name. */
  display: big(font.displayBlack, 34),
  /** A sheet's name. */
  sheet: big(font.displayBlack, 36),
  /** The name in the middle of a pushed screen's header. */
  nav: big(font.displayBlack, 26),
  title: big(font.display, 26),
  heading: big(font.display, 22),
  body: { fontFamily: font.regular, fontSize: 17, lineHeight: 23 },
  bodyStrong: { fontFamily: font.bold, fontSize: 17, lineHeight: 22 },
  sub: { fontFamily: font.regular, fontSize: 15, lineHeight: 20 },
  subStrong: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  caption: { fontFamily: font.semibold, fontSize: 13, lineHeight: 17 },
  label: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  /** The lime button, and every other button. */
  buttonLg: big(font.displayBlack, 30),
  button: { fontFamily: font.bold, fontSize: 16, lineHeight: 20 },
  num: big(font.display, 22),
  /** Small figures inside a line of text. Digits keep one width so they don't jump as they change. */
  numSm: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] },
  numLg: big(font.display, 34),
  numXl: big(font.display, 62),
  tab: big(font.display, 17),
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;

/**
 * What Big Shoulders text needs besides its font: capitals, and the space above and below taken back in.
 * A unit in Figtree inside a big number says so itself, or it would turn into capitals with it.
 */
export function tight(variant: TypeVariant): TextStyle {
  const t: TextStyle = type[variant];
  if (t.fontFamily !== font.display && t.fontFamily !== font.displayBlack) return { textTransform: 'none' };
  return { textTransform: 'uppercase', marginVertical: (0.9 * t.fontSize! - t.lineHeight!) / 2 };
}

/**
 * Big Shoulders at a size of its own, for a screen's one big name or number.
 * `line` is how far apart its lines sit, as a share of the size.
 */
export function bigType(fontSize: number, { black = false, line = 0.9 }: { black?: boolean; line?: number } = {}): TextStyle {
  const t = big(black ? font.displayBlack : font.display, fontSize);
  return { ...t, textTransform: 'uppercase', marginVertical: (line * fontSize - t.lineHeight) / 2 };
}
