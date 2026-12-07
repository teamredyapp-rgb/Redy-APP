import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackButton } from '@/components/BackButton';
import { MiniBody } from '@/components/MiniBody';
import { DIFF_COLOR, EXERCISES, MUSCLE_COLOR } from '@/constants/exercises';

const TIPS: Record<string, string[]> = {
  Chest:     ['Keep your shoulder blades retracted throughout the movement.', 'Control the eccentric — lower slowly for 2–3 seconds.', 'Drive through your chest, not your shoulders.'],
  Back:      ['Initiate the pull by depressing and retracting the scapula.', 'Think about pulling your elbows to your hips.', 'Avoid using momentum — full range of motion matters.'],
  Shoulders: ['Keep core tight to avoid lower back compensation.', 'Lead with your elbows on lateral movements.', 'Don\'t let the traps take over — focus on the delts.'],
  Arms:      ['Supinate at the top of curls for full bicep contraction.', 'Keep elbows stationary — avoid swinging.', 'For triceps, get full lockout at the top.'],
  Legs:      ['Brace your core before every rep.', 'Keep knees tracking over toes throughout the movement.', 'Drive through the full foot — avoid heel rise.'],
  Core:      ['Breathe out on the exertion phase.', 'Avoid pulling on your neck — tension stays in the abs.', 'Quality over quantity — slow controlled reps.'],
};

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const exercise = EXERCISES.find(e => e.id === id);
  const [added, setAdded] = useState(false);

  if (!exercise) {
    return (
      <View style={s.root}>
        <LinearGradient colors={['#050b1a', '#08122a', '#0c1e40']} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
        <SafeAreaView style={s.safe}>
          <View style={s.header}>
            <BackButton />
          </View>
          <View style={s.center}>
            <Text style={s.notFound}>Exercise not found</Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const muscleColor = MUSCLE_COLOR[exercise.muscle];
  const diffColor   = DIFF_COLOR[exercise.difficulty];
  const tips        = TIPS[exercise.muscle] ?? [];

  return (
    <View style={s.root}>
      <LinearGradient
        colors={['#050b1a', '#08122a', '#0c1e40']}
        start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={s.safe}>

        {/* ── Header ──────────────────────────────────────────────────────── */}
        <View style={s.header}>
          <BackButton />
          <Text style={s.headerTitle} numberOfLines={1}>{exercise.name}</Text>
          <View style={s.headerRight} />
        </View>

        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
        >

          {/* ── Diagram card ─────────────────────────────────────────────── */}
          <View style={[s.diagramCard, { borderColor: muscleColor + '30' }]}>
            <LinearGradient
              colors={[muscleColor + '0e', 'rgba(0,0,0,0.00)']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill} pointerEvents="none"
            />
            <MiniBody muscle={exercise.muscle} size="large" />
            <View style={s.diagramInfo}>
              <Text style={s.exerciseName}>{exercise.name}</Text>
              <View style={s.badgeRow}>
                <View style={[s.muscleBadge, { backgroundColor: muscleColor + '22', borderColor: muscleColor + '55' }]}>
                  <Text style={[s.muscleBadgeText, { color: muscleColor }]}>{exercise.muscle}</Text>
                </View>
                <View style={[s.diffBadge, { backgroundColor: diffColor + '18' }]}>
                  <Text style={[s.diffBadgeText, { color: diffColor }]}>{exercise.difficulty}</Text>
                </View>
              </View>
              {exercise.secondary ? (
                <Text style={s.secondary}>Also works: {exercise.secondary}</Text>
              ) : null}
            </View>
          </View>

          {/* ── Coaching tips ─────────────────────────────────────────────── */}
          <View style={s.sectionHeader}>
            <Text style={s.sectionLabel}>COACHING TIPS</Text>
          </View>
          <View style={s.glassCard}>
            <LinearGradient
              colors={['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.00)']}
              start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFill} pointerEvents="none"
            />
            {tips.map((tip, i) => (
              <View
                key={i}
                style={[s.tipRow, i < tips.length - 1 && s.tipBorder]}
              >
                <View style={[s.tipDot, { backgroundColor: muscleColor }]} />
                <Text style={s.tipText}>{tip}</Text>
              </View>
            ))}
          </View>

          {/* ── Muscle info ───────────────────────────────────────────────── */}
          <View style={s.sectionHeader}>
            <Text style={s.sectionLabel}>MUSCLE FOCUS</Text>
          </View>
          <View style={s.glassCard}>
            <LinearGradient
              colors={['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.00)']}
              start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFill} pointerEvents="none"
            />
            <View style={s.muscleRow}>
              <Text style={s.muscleRowLabel}>Primary</Text>
              <View style={[s.muscleBadge, { backgroundColor: muscleColor + '22', borderColor: muscleColor + '55' }]}>
                <Text style={[s.muscleBadgeText, { color: muscleColor }]}>{exercise.muscle}</Text>
              </View>
            </View>
            {exercise.secondary ? (
              <View style={[s.muscleRow, s.muscleRowTop]}>
                <Text style={s.muscleRowLabel}>Secondary</Text>
                <Text style={s.muscleSecondary}>{exercise.secondary}</Text>
              </View>
            ) : null}
          </View>

          {/* ── Add button ────────────────────────────────────────────────── */}
          <Pressable
            style={({ pressed }) => [
              s.addBtn,
              added
                ? { backgroundColor: muscleColor + '22', borderColor: muscleColor + '60' }
                : { backgroundColor: '#4a90e2', borderColor: 'rgba(74,144,226,0.50)' },
              pressed && { opacity: 0.80 },
            ]}
            onPress={() => {
              Haptics.notificationAsync(
                added
                  ? Haptics.NotificationFeedbackType.Warning
                  : Haptics.NotificationFeedbackType.Success,
              );
              setAdded(v => !v);
            }}
          >
            <Ionicons
              name={added ? 'checkmark-circle-outline' : 'add-circle-outline'}
              size={20}
              color={added ? muscleColor : '#ffffff'}
            />
            <Text style={[s.addBtnText, added && { color: muscleColor }]}>
              {added ? 'Added to Workout' : 'Add to Workout'}
            </Text>
          </Pressable>

        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root:   { flex: 1 },
  safe:   { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 56 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFound: { color: 'rgba(255,255,255,0.60)', fontSize: 16 },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
  },
  headerTitle: {
    flex: 1, fontSize: 17, fontWeight: '700', color: '#ffffff',
    textAlign: 'center', marginHorizontal: 8,
  },
  headerRight: { width: 68 }, // mirrors BackButton width so title stays centered

  // Diagram card
  diagramCard: {
    flexDirection: 'row', alignItems: 'center', gap: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 22, borderWidth: 1,
    padding: 20, marginBottom: 20, overflow: 'hidden',
  },
  diagramInfo:    { flex: 1, gap: 8 },
  exerciseName:   { fontSize: 20, fontWeight: '800', color: '#ffffff' },
  badgeRow:       { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  muscleBadge:    { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20, borderWidth: 1 },
  muscleBadgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  diffBadge:      { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20 },
  diffBadgeText:  { fontSize: 11, fontWeight: '600' },
  secondary:      { fontSize: 12, color: 'rgba(255,255,255,0.60)', lineHeight: 18 },

  // Section
  sectionHeader: { marginBottom: 10 },
  sectionLabel:  { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.5 },

  // Glass card
  glassCard: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 16, overflow: 'hidden', marginBottom: 20,
  },
  tipRow:    { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14 },
  tipBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.07)' },
  tipDot:    { width: 7, height: 7, borderRadius: 3.5, marginTop: 6, flexShrink: 0 },
  tipText:   { flex: 1, fontSize: 14, color: 'rgba(255,255,255,0.70)', lineHeight: 21 },

  muscleRow:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13 },
  muscleRowTop:  { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.07)' },
  muscleRowLabel: { fontSize: 13, color: 'rgba(255,255,255,0.60)', fontWeight: '600' },
  muscleSecondary: { fontSize: 13, color: 'rgba(255,255,255,0.65)', fontWeight: '600', flexShrink: 1, textAlign: 'right', marginLeft: 12 },

  // Add button
  addBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, borderRadius: 16, borderWidth: 1,
    paddingVertical: 16, marginTop: 4,
    shadowColor: '#4a90e2', shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4, shadowRadius: 14,
  },
  addBtnText: { fontSize: 16, fontWeight: '700', color: '#ffffff', letterSpacing: 0.3 },
});
