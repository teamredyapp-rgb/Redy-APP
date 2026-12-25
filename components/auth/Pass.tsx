/**
 * The Redy pass: a glossy member card with a second one behind it, on every screen
 * before you are in the app. Drawn on the 393-wide box of a StagePage.
 */

import { StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui';
import { Big, BigName } from '@/components/ui/figures';
import { widestWordFits } from '@/lib/bigNumber';
import { font } from '@/theme';

const WIDTH = 301;
const HEIGHT = 188;
const NAME = 46;
/** Room for the name, up to the bar code. */
const NAME_ROOM = 192;
const INK = '#0A0A0A';
const GLARE = 'linear-gradient(118deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.10) 26%, rgba(255,255,255,0) 26.5%)';
const BARS = [3, 1, 2, 1, 4, 1, 2, 3, 1, 1, 3, 2, 1, 4, 1, 2];

/** The card's colour, the shade it runs into, and the card behind it. */
export const PASS_COLOURS = {
  violet: ['#A48BFF', '#5B3FD6', '#2A2150'],
  sky: ['#74E4FF', '#2E8FB0', '#123039'],
  orange: ['#FF9F2E', '#C0560F', '#3A2208'],
  green: ['#66E096', '#1F8F55', '#12301F'],
} as const;

export interface PassProps {
  colour?: keyof typeof PASS_COLOURS;
  icon?: IconName;
  note: string;
  name: string;
  /** Its corner on the box it is drawn on. */
  top: number;
  left?: number;
  scale?: number;
  tilt?: number;
}

export function Pass({ colour = 'violet', icon = 'flash-outline', note, name, top, left = 46, scale = 1, tilt = -7 }: PassProps) {
  const [face, dark, back] = PASS_COLOURS[colour];
  return (
    <View style={[styles.pass, { top, left, transform: [{ scale }, { translateY: 18 }, { rotate: `${tilt}deg` }] }]}>
      <View style={[styles.card, styles.behind, { backgroundColor: back }]} />
      <View style={[styles.card, styles.face, { backgroundImage: `linear-gradient(140deg, ${face} 30%, ${dark} 120%)` }]}>
        <View style={[StyleSheet.absoluteFill, styles.glare]} />
        <View style={styles.top}>
          <Big size={30} black color={INK} maxFontSizeMultiplier={1}>Redy</Big>
          <Icon name={icon} size={30} color={INK} />
        </View>
        <View style={styles.foot}>
          <View style={{ flex: 1 }}>
            <Text maxFontSizeMultiplier={1} style={styles.note}>{note}</Text>
            <BigName size={Math.min(NAME, widestWordFits(name, NAME_ROOM))} line={0.86} color={INK} maxFontSizeMultiplier={1}>{name}</BigName>
          </View>
          <View style={styles.code}>
            {BARS.map((w, i) => <View key={i} style={{ width: w, marginRight: i % 3 ? 2 : 3, backgroundColor: INK }} />)}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pass: { position: 'absolute', width: WIDTH, height: HEIGHT, transformOrigin: 'top left' },
  card: { ...StyleSheet.absoluteFill, borderRadius: 24 },
  behind: { transform: [{ rotate: '9deg' }, { translateX: 10 }, { translateY: 8 }], boxShadow: 'inset 0px 1.5px 0px rgba(255,255,255,0.18)' },
  face: {
    paddingVertical: 16, paddingHorizontal: 18, justifyContent: 'space-between',
    boxShadow: 'inset 0px 2px 0px rgba(255,255,255,0.55), inset 0px -3px 0px rgba(0,0,0,0.18), 0px 26px 44px -16px rgba(0,0,0,0.9)',
  },
  glare: { borderRadius: 24, backgroundImage: GLARE },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  note: { fontFamily: font.bold, fontSize: 14, lineHeight: 17, color: INK, marginBottom: 3 },
  code: { flexDirection: 'row', height: 38 },
});
