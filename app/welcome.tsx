/** The first screen without an account: what Redy is, then make an account or sign in. */

import { router } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { BodyArt } from '@/components/BodyArt';
import { Button, Txt } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { StagePage } from '@/components/ui/StagePage';
import { CARD_GLOSS } from '@/components/WorkoutCard';
import { fitLine } from '@/lib/bigNumber';
import { groupLook, type BodyLook } from '@/lib/muscles';
import { layout } from '@/theme';

interface FannedCard {
  name: string;
  look: BodyLook;
  /** Its corner on the box it is drawn on. */
  left: number;
  top: number;
  tilt: number;
  /** Width and top edge of the body on the card. */
  body: { width: number; top: number };
  word: { size: number; left?: number; right?: number; bottom: number };
}

const CARD_WIDTH = 196;

/** Three workouts, fanned out. The last one lies on top. */
const CARDS: readonly FannedCard[] = [
  { name: 'Legs', look: groupLook('Legs'), left: 226, top: 79, tilt: 13, body: { width: 270, top: -6 }, word: { size: 38, right: 18, bottom: 26 } },
  {
    name: 'Pull', look: { view: 'back', colours: { lats: 'main', traps: 'help', rearDelt: 'help', biceps: 'help' } },
    left: -30, top: 79, tilt: -13, body: { width: 222, top: -8 }, word: { size: 38, left: 34, bottom: 26 },
  },
  {
    name: 'Push', look: { view: 'front', colours: { chestUp: 'main', chestLow: 'main', frontDelt: 'help', sideDelt: 'help', triceps: 'help' } },
    left: 98, top: 33, tilt: 0, body: { width: 262, top: -22 }, word: { size: 50, left: 16, bottom: 16 },
  },
];

function Fan() {
  return (
    <>
      {CARDS.map(({ name, look, left, top, tilt, body, word: { size, ...at } }) => (
        <View key={name} style={[styles.card, { left, top, transform: [{ rotate: `${tilt}deg` }] }]}>
          <View style={styles.face}>
            <BodyArt look={look} style={{ position: 'absolute', width: body.width, left: (CARD_WIDTH - body.width) / 2, top: body.top }} />
            <View style={[StyleSheet.absoluteFill, styles.fade]} />
            <View style={[StyleSheet.absoluteFill, styles.gloss]} />
            <Big size={size} black maxFontSizeMultiplier={1} style={[styles.word, at]}>{name}</Big>
          </View>
        </View>
      ))}
    </>
  );
}

const ART = { drawing: <Fan />, end: 374 };

const NAME = 'Redy';
/** The letters of the big name sit closer together than the font sets them. */
const NAME_TRACKING = -3;

export default function WelcomeScreen() {
  const { width } = useWindowDimensions();
  const room = width - layout.screenPad * 2 - NAME_TRACKING * NAME.length;
  return (
    <StagePage
      art={ART}
      footer={(
        <View style={{ gap: 10 }}>
          <Button label="Get started" onPress={() => router.replace('/signup')} />
          <Button label="I have an account" variant="outline" onPress={() => router.replace('/login')} />
        </View>
      )}
    >
      <Big size={fitLine(NAME, room, 196)} black line={0.76} maxFontSizeMultiplier={1} accessibilityRole="header" style={styles.name}>{NAME}</Big>
      <Txt tone="soft" style={styles.about}>Training, food and recovery in one place, with daily targets made for you.</Txt>
    </StagePage>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute', width: CARD_WIDTH, height: 276, borderRadius: 26,
    boxShadow: '0px 26px 44px -10px rgba(0,0,0,0.95), 0px 0px 0px 1px rgba(255,255,255,0.12)',
  },
  face: { flex: 1, borderRadius: 26, overflow: 'hidden', backgroundColor: '#101013' },
  fade: { backgroundImage: 'linear-gradient(180deg, rgba(16,16,19,0) 42%, rgba(16,16,19,0.7) 62%, #101013 78%)' },
  gloss: {
    borderRadius: 26, backgroundImage: CARD_GLOSS,
    boxShadow: 'inset 0px 1.5px 0px rgba(255,255,255,0.30), inset 0px 0px 0px 1px rgba(255,255,255,0.07)',
  },
  word: { position: 'absolute' },
  name: { letterSpacing: NAME_TRACKING, marginLeft: -7 },
  about: { fontSize: 19, lineHeight: 27, marginTop: 22, marginBottom: 10 },
});
