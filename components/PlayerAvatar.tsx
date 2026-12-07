/**
 * A person's initial on a neutral disc. Everyone looks the same by default;
 * `ring` marks a meaningful state (you, the host) and the corner badge shows
 * done / PR / host with an icon big enough to read.
 */

import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { Txt, type IconName } from '@/components/ui';
import { font, useTheme } from '@/theme';

const BADGE_ICON: Record<'pr' | 'done' | 'host', IconName> = {
  pr: 'trending-up',
  done: 'checkmark',
  host: 'star-outline',
};

export function PlayerAvatar({
  id, name, size = 40, ring, badge,
}: {
  id: string;
  name: string;
  size?: number;
  /** Optional ring colour (e.g. you, the host). */
  ring?: string;
  /** Small corner badge. */
  badge?: 'pr' | 'done' | 'host';
}) {
  const { c } = useTheme();
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  const fontSize = Math.max(13, Math.round(size * 0.42));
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
          backgroundColor: c.panelHi,
          borderWidth: ring ? 2 : 1,
          borderColor: ring ?? c.line,
        }}
      >
        <Txt
          variant="subStrong"
          maxFontSizeMultiplier={1}
          style={{ fontFamily: font.semibold, fontSize, lineHeight: Math.round(fontSize * 1.2) }}
        >
          {initial}
        </Txt>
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
          <Ionicons
            name={BADGE_ICON[badge]}
            size={Math.round(badgeSize * 0.62)}
            color={badge === 'host' ? c.accentFg : c.onAccent}
          />
        </View>
      )}
    </View>
  );
}
