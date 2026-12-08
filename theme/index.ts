import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { palettes, type Palette, type Scheme } from './tokens';

export * from './tokens';
export * from './motion';

/** The active colour scheme and its palette. Dark is the default look. */
export function useTheme(): { scheme: Scheme; c: Palette } {
  const scheme: Scheme = useColorScheme() === 'light' ? 'light' : 'dark';
  return { scheme, c: palettes[scheme] };
}

/**
 * Styles that depend on the palette:
 *   const useStyles = makeStyles(c => ({ root: { backgroundColor: c.bg } }));
 *   const s = useStyles();
 * Each scheme's sheet is built once and reused.
 */
export function makeStyles<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(build: (c: Palette) => T) {
  const cache: Partial<Record<Scheme, T>> = {};
  return function useStyles(): T {
    const { scheme, c } = useTheme();
    return (cache[scheme] ??= StyleSheet.create(build(c)));
  };
}
