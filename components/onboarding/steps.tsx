/**
 * The question steps of onboarding. Each one only renders its fields; the
 * screen owns the answers, the progress header and the one primary button.
 */

import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Chip, ChipWrap, TextField } from '@/components/ui/forms';
import { Segmented } from '@/components/ui/Segmented';
import { Txt, type IconName } from '@/components/ui';
import type { Gender } from '@/lib/nutritionTargets';
import type { UnitSystem } from '@/lib/unitSystem';
import { space } from '@/theme';
import { ChoiceRow, NumberField } from './fields';
import { ageError, weightIsValid, withUnits, type OnboardingForm } from './form';
import { RedyMark } from './RedyMark';

export interface StepProps {
  form: OnboardingForm;
  update: (patch: Partial<OnboardingForm>) => void;
  setForm: (next: (prev: OnboardingForm) => OnboardingForm) => void;
}

export const GOALS: readonly { id: string; label: string; sub: string; icon: IconName; iconOn: IconName }[] = [
  { id: 'lose_weight', label: 'Lose weight', sub: 'Eat a little under what you burn', icon: 'flame-outline', iconOn: 'flame' },
  { id: 'build_muscle', label: 'Build muscle', sub: 'Eat a little over what you burn', icon: 'barbell-outline', iconOn: 'barbell' },
  { id: 'improve_performance', label: 'Improve performance', sub: 'Eat to match your training', icon: 'flash-outline', iconOn: 'flash' },
  { id: 'stay_healthy', label: 'Stay healthy', sub: 'Eat to hold your weight steady', icon: 'heart-outline', iconOn: 'heart' },
];

export const ACTIVITY_LEVELS: readonly { id: string; label: string; sub: string }[] = [
  { id: 'sedentary', label: 'Sedentary', sub: 'Desk job, little or no exercise' },
  { id: 'lightly_active', label: 'Lightly active', sub: '1–3 light workouts a week' },
  { id: 'moderately_active', label: 'Moderately active', sub: '3–5 workouts a week' },
  { id: 'very_active', label: 'Very active', sub: '6 or more workouts a week, or a physical job' },
];

const GENDERS: readonly { id: Gender; label: string }[] = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
  { id: 'other', label: 'Prefer not to say' },
];

const UNIT_LABELS: Record<UnitSystem, string> = { imperial: 'lbs / ft', metric: 'kg / cm' };

/** Heading and one line of context at the top of a question step. */
function StepIntro({ title, sub }: { title: string; sub: string }) {
  return (
    <View style={{ gap: space.sm, marginBottom: space.xl }}>
      <Txt variant="title" accessibilityRole="header">{title}</Txt>
      <Txt variant="body" tone="muted">{sub}</Txt>
    </View>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.sm }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Txt variant="subStrong">{label}</Txt>
      {children}
    </View>
  );
}

// ─── Welcome ───────────────────────────────────────────────────────────────────

export function WelcomeStep() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg }}>
      <RedyMark size={140} />
      <Txt variant="body" tone="muted" style={{ textAlign: 'center', maxWidth: 300 }}>
        Training, food and recovery in one place, with daily targets made for you.
      </Txt>
    </View>
  );
}

// ─── About you: name, age, gender ──────────────────────────────────────────────

export function AboutStep({ form, update }: StepProps) {
  // Show the age message once the field is left, or as soon as it can't be right
  const [ageTouched, setAgeTouched] = useState(false);
  const ageMsg = ageTouched || form.age.trim().length >= 3 ? ageError(form.age) : null;

  return (
    <View style={{ gap: space.xl }}>
      <StepIntro title="About you" sub="Your name is how Redy greets you. Age and gender tune your daily targets." />
      <TextField
        label="First name"
        value={form.name}
        onChangeText={name => update({ name })}
        placeholder="Alex"
        autoCapitalize="words"
        autoComplete="given-name"
        textContentType="givenName"
        returnKeyType="done"
        maxLength={40}
      />
      <NumberField
        label="Age"
        unit="years"
        keyboardType="number-pad"
        value={form.age}
        onChangeText={age => update({ age })}
        onBlur={() => setAgeTouched(true)}
        error={ageMsg}
      />
      <Group label="Gender">
        <ChipWrap>
          {GENDERS.map(g => (
            <Chip key={g.id} label={g.label} selected={form.gender === g.id} onPress={() => update({ gender: g.id })} />
          ))}
        </ChipWrap>
      </Group>
    </View>
  );
}

// ─── Your body: units, weights, height, body fat ───────────────────────────────

export function BodyStep({ form, update, setForm }: StepProps) {
  const metric = form.unitSystem === 'metric';
  const wtUnit = metric ? 'kg' : 'lbs';
  const wtSpoken = metric ? 'kilograms' : 'pounds';
  const [weightTouched, setWeightTouched] = useState(false);
  const weightMsg = weightTouched && form.currentWeight.trim() && !weightIsValid(form.currentWeight)
    ? `Enter your weight in ${wtUnit}`
    : null;

  return (
    <View style={{ gap: space.xl }}>
      <StepIntro title="Your body" sub="Used to work out your daily calories and macros." />
      <View style={{ gap: space.sm }}>
        <Txt variant="subStrong">Units</Txt>
        <Segmented
          label="Units"
          options={['imperial', 'metric'] as const}
          labels={UNIT_LABELS}
          value={form.unitSystem}
          onChange={next => setForm(prev => withUnits(prev, next))}
        />
      </View>
      <NumberField
        label="Current weight"
        unit={wtUnit}
        unitSpoken={wtSpoken}
        value={form.currentWeight}
        onChangeText={currentWeight => update({ currentWeight })}
        onBlur={() => setWeightTouched(true)}
        error={weightMsg}
      />
      <NumberField
        label="Goal weight"
        unit={wtUnit}
        unitSpoken={wtSpoken}
        optional
        value={form.goalWeight}
        onChangeText={goalWeight => update({ goalWeight })}
      />
      {metric ? (
        <NumberField
          label="Height"
          unit="cm"
          unitSpoken="centimetres"
          optional
          hint="Needed to work out your daily targets."
          value={form.heightCm}
          onChangeText={heightCm => update({ heightCm })}
        />
      ) : (
        <View style={{ gap: space.sm }}>
          <Txt variant="subStrong">
            Height<Txt variant="sub" tone="muted">  optional</Txt>
          </Txt>
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <NumberField
              label="Height"
              hideLabel
              unit="ft"
              unitSpoken="feet"
              keyboardType="number-pad"
              optional
              value={form.heightFt}
              onChangeText={heightFt => update({ heightFt })}
              style={{ flex: 1 }}
            />
            <NumberField
              label="Height"
              hideLabel
              unit="in"
              unitSpoken="inches"
              keyboardType="number-pad"
              optional
              value={form.heightIn}
              onChangeText={heightIn => update({ heightIn })}
              style={{ flex: 1 }}
            />
          </View>
          <Txt variant="caption" tone="muted">Needed to work out your daily targets.</Txt>
        </View>
      )}
      <NumberField
        label="Body fat"
        unit="%"
        unitSpoken="percent"
        optional
        placeholder="18"
        value={form.bodyFat}
        onChangeText={bodyFat => update({ bodyFat })}
      />
    </View>
  );
}

// ─── Goal ──────────────────────────────────────────────────────────────────────

export function GoalStep({ form, update }: StepProps) {
  return (
    <View>
      <StepIntro title="Your main goal" sub="Pick the one that matters most right now." />
      <View style={{ gap: space.sm }} accessibilityRole="radiogroup" accessibilityLabel="Main goal">
        {GOALS.map(g => (
          <ChoiceRow
            key={g.id}
            title={g.label}
            sub={g.sub}
            icon={g.icon}
            iconSelected={g.iconOn}
            selected={form.goal === g.id}
            onPress={() => update({ goal: g.id })}
          />
        ))}
      </View>
    </View>
  );
}

// ─── Activity level ────────────────────────────────────────────────────────────

export function ActivityStep({ form, update }: StepProps) {
  return (
    <View>
      <StepIntro title="How active are you?" sub="Your targets are set to match how much you move." />
      <View style={{ gap: space.sm }} accessibilityRole="radiogroup" accessibilityLabel="Activity level">
        {ACTIVITY_LEVELS.map(a => (
          <ChoiceRow
            key={a.id}
            title={a.label}
            sub={a.sub}
            selected={form.activityLevel === a.id}
            onPress={() => update({ activityLevel: a.id })}
          />
        ))}
      </View>
    </View>
  );
}
