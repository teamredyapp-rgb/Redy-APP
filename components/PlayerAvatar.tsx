import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

const PALETTE = ['#4a90e2', '#ff4f8b', '#3ecf8e', '#ff9500', '#a78bfa', '#22d3ee', '#ef4444', '#ffd60a'];

/** Same person → same colour on every phone. */
export function colorFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(h) % PALETTE.length];
}

export function PlayerAvatar({
  id, name, size = 40, ring, badge,
}: {
  id: string;
  name: string;
  size?: number;
  /** Optional ring colour (e.g. finished / PR). */
  ring?: string;
  /** Small corner badge. */
  badge?: 'pr' | 'done' | 'host';
}) {
  const color = colorFor(id);
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  return (
    <View style={{ width: size, height: size }}>
      <View style={[
        st.circle,
        {
          width: size, height: size, borderRadius: size / 2,
          backgroundColor: color + '2e', borderColor: ring ?? color + '80',
          borderWidth: ring ? 2 : 1,
        },
      ]}>
        <Text style={[st.initial, { color, fontSize: size * 0.42 }]}>{initial}</Text>
      </View>
      {badge && (
        <View style={[st.badge, badge === 'pr' && st.badgePR, badge === 'done' && st.badgeDone, badge === 'host' && st.badgeHost]}>
          {badge === 'pr'   && <Text style={st.badgeEmoji}>🔥</Text>}
          {badge === 'done' && <Ionicons name="checkmark" size={10} color="#04120b" />}
          {badge === 'host' && <Ionicons name="star" size={9} color="#2a1f00" />}
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  circle:  { alignItems: 'center', justifyContent: 'center' },
  initial: { fontWeight: '800' },
  badge: {
    position: 'absolute', right: -3, bottom: -3,
    width: 18, height: 18, borderRadius: 9,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#0a0f1e',
  },
  badgePR:   { backgroundColor: '#2a0f16' },
  badgeDone: { backgroundColor: '#3ecf8e' },
  badgeHost: { backgroundColor: '#ffd60a' },
  badgeEmoji: { fontSize: 9 },
});
