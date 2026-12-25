/** A face in its story ring: violet for new, quiet once seen, dashed while there is nothing on yours. */

import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { PlayerAvatar, SEEN_RING } from '@/components/PlayerAvatar';
import { Big } from '@/components/ui/figures';
import { initialOf } from '@/lib/social';
import { useTheme } from '@/theme';

export const STORY_RING = 62;
const FACE = 50;
const DASHES = 19;
const DASH = 6;
/** The middle of a 2-point line along the outside. */
const R = STORY_RING / 2 - 1;

export function StoryRing({ id, name, me, seen }: { id: string; name: string; me?: boolean; seen?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.ring, { borderColor: seen ? SEEN_RING : c.violet }]}>
      <PlayerAvatar id={id} name={name} me={me} size={FACE} />
    </View>
  );
}

/** Yours before anything is on it. */
export function EmptyRing({ name }: { name: string }) {
  return (
    <View style={styles.empty}>
      <Svg width={STORY_RING} height={STORY_RING} style={StyleSheet.absoluteFill}>
        <Circle
          cx={STORY_RING / 2} cy={STORY_RING / 2} r={R} fill="none" stroke="#5A5A63" strokeWidth={2}
          strokeDasharray={`${DASH} ${(2 * Math.PI * R) / DASHES - DASH}`}
          transform={`rotate(-90 ${STORY_RING / 2} ${STORY_RING / 2})`}
        />
      </Svg>
      <View style={styles.face}>
        <Big size={21} color="#8E8E96" maxFontSizeMultiplier={1}>{initialOf(name)}</Big>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { width: STORY_RING, height: STORY_RING, borderRadius: STORY_RING / 2, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  empty: { width: STORY_RING, height: STORY_RING, alignItems: 'center', justifyContent: 'center' },
  face: { width: FACE, height: FACE, borderRadius: FACE / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: '#141417' },
});
