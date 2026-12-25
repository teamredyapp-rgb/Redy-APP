/**
 * A person's initials on a violet disc; yours is lime. A ring says they are here with
 * you, or have a story up, and the corner badge shows a record or a finished workout.
 */

import { View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Big } from '@/components/ui/figures';
import { initials } from '@/lib/social';
import { useTheme } from '@/theme';

/** Three violets, so faces next to each other can be told apart. */
const FACES = ['#3A2A78', '#2C2462', '#45307E'] as const;
/** Everybody keeps their own. */
const faceOf = (id: string) => FACES[[...id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % FACES.length];

/** The ring stands this far off the face, and is this thick. */
const RING_GAP = 3;
const RING = 2.5;
/** The ring of a story you have seen. */
export const SEEN_RING = '#4A4560';

export function PlayerAvatar({ id, name, size = 46, me, ring, badge, on }: {
  id: string;
  name: string;
  size?: number;
  me?: boolean;
  ring?: boolean | 'seen';
  badge?: 'pr' | 'done';
  /** The colour behind it, which the ring's gap and the badge's edge are drawn in. */
  on?: string;
}) {
  const { c } = useTheme();
  const colour = me ? c.accent : c.violet;
  const behind = on ?? c.bg;
  return (
    // The name and state are always written next to the avatar, so it is hidden from screen readers.
    <View
      testID={`avatar-${id}`}
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={{
          width: size, height: size, borderRadius: size / 2,
          alignItems: 'center', justifyContent: 'center',
          backgroundColor: me ? c.accentFace : faceOf(id),
          ...(ring && { boxShadow: `0px 0px 0px ${RING_GAP}px ${behind}, 0px 0px 0px ${RING_GAP + RING}px ${ring === 'seen' ? SEEN_RING : colour}` }),
        }}
      >
        <Big size={Math.max(12, Math.round(size * 0.41))} color={me ? c.accent : c.violetText} maxFontSizeMultiplier={1}>{initials(name)}</Big>
      </View>
      {badge && (
        <View
          style={{
            position: 'absolute', right: -7, bottom: -5, width: 23, height: 23, borderRadius: 12,
            alignItems: 'center', justifyContent: 'center', backgroundColor: colour, borderWidth: 2.5, borderColor: behind,
          }}
        >
          <Icon name={badge === 'pr' ? 'trending-up-outline' : 'checkmark'} size={14} color="#000000" />
        </View>
      )}
    </View>
  );
}
