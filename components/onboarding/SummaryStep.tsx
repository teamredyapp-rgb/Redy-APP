/**
 * Last onboarding step: the earned moment. The orb fills to full on the hero
 * spring, then the daily targets show as mono numbers. Under Reduce Motion the
 * orb is simply full and nothing moves. When targets can't be worked out yet,
 * it says exactly what is missing and offers the step to add it.
 */

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

import { Button, Panel, SectionLabel, Txt } from '@/components/ui';
import { VoltOrb } from '@/components/VoltOrb';
import { DEFAULT_TARGETS } from '@/lib/nutritionTargets';
import { makeStyles, space, spring, useTheme } from '@/theme';
import { AGE_MAX, AGE_MIN, targetsFor, type MissingForTargets, type OnboardingForm } from './form';

const ORB_SIZE = 140;
const FILL_DELAY_MS = 180;

const MISSING: Record<MissingForTargets, { text: string; action: string }> = {
  weight: { text: 'Add your current weight to see your daily targets.', action: 'Add your weight' },
  age: { text: `Enter an age between ${AGE_MIN} and ${AGE_MAX} to see your daily targets.`, action: 'Fix your age' },
  height: { text: 'Add your height to see your daily targets.', action: 'Add your height' },
  goal: { text: 'Pick a main goal to see your daily targets.', action: 'Pick a goal' },
  activity: { text: 'Pick an activity level to see your daily targets.', action: 'Pick an activity level' },
};

export function SummaryStep({ form, onFix }: {
  form: OnboardingForm;
  /** Go back to the step where the missing answer is asked. */
  onFix: (missing: MissingForTargets) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const reduceMotion = useReducedMotion();
  const pop = useSharedValue(reduceMotion ? 1 : 0);
  const [fill, setFill] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    pop.set(withSpring(1, spring.hero));
    const t = setTimeout(() => setFill(1), FILL_DELAY_MS);
    return () => clearTimeout(t);
  }, [pop, reduceMotion]);

  const popStyle = useAnimatedStyle(() => ({
    opacity: Math.min(pop.get(), 1),
    transform: [{ scale: 0.82 + 0.18 * pop.get() }],
  }));

  const name = form.name.trim();
  const result = targetsFor(form);

  return (
    <View style={s.root}>
      <Animated.View style={[s.hero, popStyle]}>
        <VoltOrb
          size={ORB_SIZE}
          progress={reduceMotion ? 1 : fill}
          accessibilityLabel="Setup complete"
        />
      </Animated.View>
      <View style={s.heading}>
        <Txt variant="title" accessibilityRole="header" style={s.center}>
          {name ? `You're Redy, ${name}` : "You're Redy"}
        </Txt>
        <Txt variant="body" tone="muted" style={s.center}>
          {'macros' in result ? 'Your daily targets, from your stats and goal.' : 'Almost there.'}
        </Txt>
      </View>

      {'macros' in result ? (
        <Panel style={s.targets}>
          <View
            accessible
            accessibilityLabel={`Daily target: ${result.macros.cals} calories, ${result.macros.prot} grams protein, ${result.macros.carbs} grams carbs, ${result.macros.fat} grams fat`}
          >
            <SectionLabel>Calories</SectionLabel>
            <Txt variant="numXl">
              {result.macros.cals.toLocaleString()}
              <Txt variant="numSm" tone="muted">  cal a day</Txt>
            </Txt>
            <View style={s.macroRow}>
              {([
                ['Protein', result.macros.prot],
                ['Carbs', result.macros.carbs],
                ['Fat', result.macros.fat],
              ] as const).map(([label, grams], i) => (
                <View key={label} style={[s.macro, i === 0 ? s.macroFirst : s.macroDivider]}>
                  <Txt variant="numLg">
                    {grams}<Txt variant="numSm" tone="muted"> g</Txt>
                  </Txt>
                  <Txt variant="sub" tone="muted">{label}</Txt>
                </View>
              ))}
            </View>
          </View>
        </Panel>
      ) : (
        <Panel style={s.missing}>
          <Txt variant="bodyStrong" accessibilityLiveRegion="polite">{MISSING[result.missing].text}</Txt>
          <Txt variant="sub" tone="muted">
            Until then Redy uses a standard {DEFAULT_TARGETS.kcal.toLocaleString()} cal target.
          </Txt>
          <Button
            label={MISSING[result.missing].action}
            variant="outline"
            size="md"
            haptic="select"
            onPress={() => onFix(result.missing)}
          />
        </Panel>
      )}

      <View style={s.note}>
        <Ionicons name="pulse-outline" size={22} color={c.accentFg} />
        <Txt variant="sub" tone="muted" style={s.noteText}>
          Each morning, a quick check-in on sleep, energy, soreness and mood gives you a recovery
          score from 1 to 10, so you know how hard to push that day.
        </Txt>
      </View>
      <Txt variant="caption" tone="muted" style={s.center}>
        You can change your weight and goal weight on Today at any time.
      </Txt>
      <Txt variant="caption" tone="muted" style={s.center}>
        Redy gives general fitness and nutrition estimates, not medical advice. Check with a doctor before you start a
        new exercise or eating plan, especially if you have a health condition. By continuing you agree that Redy uses
        the health details you entered to work out your targets, as set out in the{' '}
        <Txt
          variant="caption" tone="accent" accessibilityRole="link" style={s.link}
          onPress={() => router.push('/privacy')}
        >Privacy Policy</Txt>.
      </Txt>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  root: { gap: space.xl },
  hero: { alignItems: 'center', marginTop: space.sm },
  heading: { gap: space.sm, alignItems: 'center' },
  center: { textAlign: 'center' },
  link: { textDecorationLine: 'underline' },
  targets: { gap: space.sm },
  macroRow: { flexDirection: 'row', marginTop: space.lg, borderTopWidth: 1, borderTopColor: c.line, paddingTop: space.md },
  macro: { flex: 1, gap: 2, paddingHorizontal: space.sm },
  macroFirst: { paddingLeft: 0 },
  macroDivider: { borderLeftWidth: 1, borderLeftColor: c.line, paddingLeft: space.md },
  missing: { gap: space.md },
  note: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  noteText: { flex: 1 },
}));
