/**
 * The two camera ways to log food, side by side under the search field.
 */

import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { PressableScale, Txt, type IconName } from '@/components/ui';
import { GlassFill } from '@/components/ui/Glass';
import { makeStyles, radius, space, useTheme } from '@/theme';

function Tool({ icon, label, hint, onPress }: { icon: IconName; label: string; hint: string; onPress: () => void }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <PressableScale onPress={onPress} haptic="light" accessibilityLabel={label} accessibilityHint={hint} style={s.tool}>
      <GlassFill radius={radius.md} />
      <Ionicons name={icon} size={22} color={c.accentFg} />
      <Txt variant="subStrong" numberOfLines={1}>{label}</Txt>
    </PressableScale>
  );
}

export function LogTools({ onBarcode, onPhoto }: { onBarcode: () => void; onPhoto: () => void }) {
  const s = useStyles();
  return (
    <View style={s.row}>
      <Tool icon="barcode-outline" label="Scan barcode" hint="Opens the camera to scan a package" onPress={onBarcode} />
      <Tool icon="camera-outline" label="Snap a photo" hint="Opens the camera; Redy estimates the food" onPress={onPhoto} />
    </View>
  );
}

const useStyles = makeStyles(c => ({
  row: { flexDirection: 'row', gap: space.sm },
  tool: {
    flex: 1, height: 56, borderRadius: radius.md,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
    paddingHorizontal: space.sm,
  },
}));
