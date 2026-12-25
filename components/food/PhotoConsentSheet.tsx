/** Asked once per account, before the first photo leaves the phone: who gets it, and what for. */

import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Button, Icon, Txt, type IconName } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import { CLOSE_MS, Sheet } from '@/components/ui/Sheet';
import { useTheme } from '@/theme';

function Card({ icon, label, color, fill }: { icon: IconName; label: string; color: string; fill: string }) {
  return (
    <View
      style={{
        flex: 1, borderRadius: 20, paddingVertical: 16, paddingHorizontal: 14,
        backgroundColor: fill, boxShadow: `inset 0px 1.5px 0px ${color}55`,
      }}
    >
      <Icon name={icon} size={22} color={color} />
      <Big size={22} black color={color} numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ marginTop: 14.5 }}>{label}</Big>
    </View>
  );
}

export function PhotoConsentSheet({ visible, onAgree, onClose }: { visible: boolean; onAgree: () => void; onClose: () => void }) {
  const { c } = useTheme();
  const openPolicy = () => {
    onClose();
    setTimeout(() => router.push('/privacy'), CLOSE_MS);
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Send photos to an AI service?"
      footer={(
        <View style={{ gap: 10 }}>
          <Button label="Agree" onPress={onAgree} />
          <Button label="Not now" variant="secondary" haptic="select" onPress={onClose} />
        </View>
      )}
    >
      <View
        accessible
        accessibilityLabel="The picture becomes your calories"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 16 }}
      >
        <Card icon="camera-outline" label="The picture" color={c.accent} fill="#1A2207" />
        <Icon name="arrow-forward" size={22} color={c.textMuted} style={{ width: 28, alignItems: 'center' }} />
        <Card icon="restaurant-outline" label="Your calories" color={c.orange} fill="#24170A" />
      </View>
      <Txt tone="soft" style={{ lineHeight: 25, marginVertical: 4 }}>
        To estimate your food, Redy sends the photo to Anthropic, an AI company. Only the picture is sent, not your name or account.
      </Txt>
      <Txt tone="muted" style={{ fontSize: 16, marginTop: 10 }}>
        Redy does not keep the photo. You can stop using this at any time. More in the{' '}
        <Text accessibilityRole="link" onPress={openPolicy} style={{ color: c.textSoft, textDecorationLine: 'underline' }}>Privacy Policy</Text>.
      </Txt>
    </Sheet>
  );
}
