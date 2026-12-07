/**
 * WrappedEntryCard — Progress tab door into Redy Wrapped.
 * Big and loud in Dec/Jan; a quiet "year so far" row the rest of the year.
 */

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, space, type } from '@/constants/theme';
import { wrappedSeason } from '@/lib/wrapped';

export function WrappedEntryCard() {
  const { year, inSeason } = wrappedSeason();
  const open = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({ pathname: '/wrapped', params: { year: String(year) } });
  };

  if (!inSeason) {
    return (
      <Pressable onPress={open} style={({ pressed }) => [st.slim, pressed && { opacity: 0.8 }]}>
        <Text style={st.slimEmoji}>🚀</Text>
        <View style={{ flex: 1 }}>
          <Text style={type.bodyStrong}>Your {year} so far</Text>
          <Text style={type.secondary}>A preview of your Redy Wrapped</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.5)" />
      </Pressable>
    );
  }

  return (
    <Pressable onPress={open} style={({ pressed }) => [st.card, pressed && { transform: [{ scale: 0.99 }] }]}>
      <LinearGradient colors={['#ff4f8b', '#8b6cf6', '#2f6fd6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Text style={st.kicker}>REDY WRAPPED</Text>
      <Text style={st.title}>Your {year} is here.</Text>
      <Text style={st.sub}>Favorite lift, biggest progress, every PR and who you trained with.</Text>
      <View style={st.cta}>
        <Ionicons name="play" size={14} color="#0a0f1e" />
        <Text style={st.ctaText}>Watch</Text>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: 'hidden', padding: space.xl, marginBottom: space.xl },
  kicker: { fontSize: 11, fontWeight: '900', letterSpacing: 2.2, color: 'rgba(255,255,255,0.85)' },
  title: { fontSize: 28, fontWeight: '900', color: '#fff', letterSpacing: -0.6, marginTop: space.sm },
  sub: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.88)', marginTop: space.xs, lineHeight: 20 },
  cta: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: space.lg, paddingHorizontal: space.lg, height: 38, borderRadius: radius.pill, backgroundColor: '#fff',
  },
  ctaText: { fontSize: 14, fontWeight: '900', color: '#0a0f1e' },
  slim: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, marginBottom: space.xl,
    borderRadius: radius.lg, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
  },
  slimEmoji: { fontSize: 24 },
});
