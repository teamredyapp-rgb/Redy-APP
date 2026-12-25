/**
 * A person's initial on a violet disc; yours is lime. `ring` marks a meaningful
 * state (you, the host) and the corner badge shows done / PR / host with an icon
 * big enough to read.
 */

import { Icon } from '@/components/ui/Icon';
import { View } from 'react-native';

import type { IconName } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { useTheme } from '@/theme';

const BADGE_ICON: Record<'pr' | 'done' | 'host', IconName> = {
  pr: 'trending-up',
  done: 'checkmark',
  host: 'star-outline',
};

export function PlayerAvatar({
  id, name, size = 40, me, ring, badge,
}: {
  id: string;
  name: string;
  size?: number;
  me?: boolean;
  /** Optional ring colour (e.g. you, the host). */
  ring?: string;
  /** Small corner badge. */
  badge?: 'pr' | 'done' | 'host';
}) {
  const { c } = useTheme();
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  const badgeSize = Math.max(20, Math.round(size * 0.5));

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
          backgroundColor: me ? c.accentFace : c.violetFace,
          borderWidth: ring ? 2 : 0,
          borderColor: ring,
        }}
      >
        <Big size={Math.max(13, Math.round(size * 0.41))} color={me ? c.accent : c.violetText} maxFontSizeMultiplier={1}>{initial}</Big>
      </View>
      {badge && (
        <View
          style={{
            position: 'absolute', right: -4, bottom: -4,
            width: badgeSize, height: badgeSize, borderRadius: badgeSize / 2,
            alignItems: 'center', justifyContent: 'center',
            backgroundColor: badge === 'host' ? c.panelHi : c.accent,
            borderWidth: 2, borderColor: c.panel,
          }}
        >
          <Icon
            name={BADGE_ICON[badge]}
            size={Math.round(badgeSize * 0.62)}
            color={badge === 'host' ? c.accentFg : c.onAccent}
          />
        </View>
      )}
    </View>
  );
}
