/**
 * The questions of setup. Each one only renders its fields; the screen owns
 * the answers, the progress at the top and the button.
 */

import { useState } from 'react';
import { View } from 'react-native';

import { Txt } from '@/components/ui';
import { PageName } from '@/components/ui/figures';
import { Chip, ChipWrap, TextField } from '@/components/ui/forms';
import { Segmented } from '@/components/ui/Segmented';
import type { Gender } from '@/lib/nutritionTargets';
import type { UnitSystem } from '@/lib/unitSystem';
import { Choice, NumberField, NumberRow } from './fields';
import { AGE_MAX, AGE_MIN, ageError, stepHeight, stepNumber, SUGGESTED, weightIsValid, withUnits, type OnboardingForm } from './form';

export interface StepProps {
  form: OnboardingForm;
  update: (patch: Partial<OnboardingForm>) => void;
  setForm: (next: (prev: OnboardingForm) => OnboardingForm) => void;
}

interface Option { id: string; label: string; sub: string }

const GOALS: readonly Option[] = [
  { id: 'lose_weight', label: 'Lose weight', sub: 'Eat a little under what you burn' },
  { id: 'build_muscle', label: 'Build muscle', sub: 'Eat a little over what you burn' },
  { id: 'improve_performance', label: 'Improve performance', sub: 'Eat to match your training' },
  { id: 'stay_healthy', label: 'Stay healthy', sub: 'Eat to hold your weight steady' },
];

const ACTIVITY_LEVELS: readonly Option[] = [
  { id: 'sedentary', label: 'Sedentary', sub: 'Desk job, little or no exercise' },
  { id: 'lightly_active', label: 'Lightly active', sub: '1 to 3 light workouts a week' },
  { id: 'moderately_active', label: 'Moderately active', sub: '3 to 5 workouts a week' },
  { id: 'very_active', label: 'Very active', sub: '6 or more a week, or a physical job' },
];

const GENDERS: readonly { id: Gender; label: string }[] = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
  { id: 'other', label: 'Prefer not to say' },
];

const UNIT_LABELS: Record<UnitSystem, string> = { imperial: 'lb and ft', metric: 'kg and cm' };

/** A question's big title and why it is asked. */
function Intro({ title, sub }: { title: string; sub: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <PageName size={72} line={0.84}>{title}</PageName>
      <Txt tone="soft" style={{ lineHeight: 24, marginTop: 8 }}>{sub}</Txt>
    </View>
  );
}

// ─── About you: name, age, gender ──────────────────────────────────────────────

export function AboutStep({ form, update }: StepProps) {
  // Show the age message once the field is left, or as soon as it can't be right
  const [ageTouched, setAgeTouched] = useState(false);
  const ageMsg = ageTouched || form.age.trim().length >= 3 ? ageError(form.age) : null;

  return (
    <View>
      <Intro title="About you" sub="Your name is how Redy greets you. Age and gender set your daily targets." />
      <View style={{ marginTop: 14 }}>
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
      </View>
      <NumberRow label="Age" error={ageMsg} onStep={by => update({ age: stepNumber(form.age, SUGGESTED.age, by, AGE_MIN, AGE_MAX) })}>
        <NumberField
          label="Age in years" whole maxLength={3}
          value={form.age} suggested={SUGGESTED.age}
          onChangeText={age => update({ age })} onBlur={() => setAgeTouched(true)}
        />
      </NumberRow>
      <View style={{ marginTop: 18, gap: 7 }} accessibilityRole="radiogroup" accessibilityLabel="Gender">
        <Txt variant="subStrong">Gender</Txt>
        <ChipWrap>
          {GENDERS.map(g => (
            <Chip key={g.id} label={g.label} selected={form.gender === g.id} onPress={() => update({ gender: g.id })} />
          ))}
        </ChipWrap>
      </View>
    </View>
  );
}

// ─── Your body: units, weights, height, body fat ───────────────────────────────

/** The lightest and heaviest the buttons go. Anything can be typed. */
const WEIGHTS: Record<UnitSystem, [number, number]> = { imperial: [50, 700], metric: [20, 320] };
const BODY_FAT: [number, number] = [3, 70];

export function BodyStep({ form, update, setForm }: StepProps) {
  const units = form.unitSystem;
  const metric = units === 'metric';
  const wtUnit = metric ? 'kg' : 'lb';
  const wtSpoken = metric ? 'kilograms' : 'pounds';
  const [weightTouched, setWeightTouched] = useState(false);
  const weightMsg = weightTouched && form.currentWeight.trim() && !weightIsValid(form.currentWeight)
    ? `Enter your weight in ${wtUnit}`
    : null;
  const suggestedWeight = SUGGESTED.weight[units];
  // A goal weight is usually near where somebody is now
  const suggestedGoal = weightIsValid(form.currentWeight) ? form.currentWeight : suggestedWeight;

  return (
    <View>
      <Intro title="Your body" sub="This sets your daily calories and macros." />
      <View style={{ marginBottom: 4 }}>
        <Segmented
          label="Units"
          options={['imperial', 'metric'] as const}
          labels={UNIT_LABELS}
          value={units}
          onChange={next => setForm(prev => withUnits(prev, next))}
        />
      </View>
      <NumberRow
        first label="Weight" error={weightMsg}
        onStep={by => update({ currentWeight: stepNumber(form.currentWeight, suggestedWeight, by, ...WEIGHTS[units]) })}
      >
        <NumberField
          label={`Weight in ${wtSpoken}`} unit={wtUnit}
          value={form.currentWeight} suggested={suggestedWeight}
          onChangeText={currentWeight => update({ currentWeight })} onBlur={() => setWeightTouched(true)}
        />
      </NumberRow>
      <NumberRow label="Goal weight" onStep={by => update({ goalWeight: stepNumber(form.goalWeight, suggestedGoal, by, ...WEIGHTS[units]) })}>
        <NumberField
          label={`Goal weight in ${wtSpoken}`} unit={wtUnit}
          value={form.goalWeight} suggested={suggestedGoal}
          onChangeText={goalWeight => update({ goalWeight })}
        />
      </NumberRow>
      <NumberRow label="Height" onStep={by => update(stepHeight(form, by))}>
        {metric ? (
          <NumberField
            label="Height in centimetres" unit="cm"
            value={form.heightCm} suggested={SUGGESTED.heightCm}
            onChangeText={heightCm => update({ heightCm })}
          />
        ) : (
          <>
            <NumberField
              label="Height, feet" unit="ft" whole maxLength={1}
              value={form.heightFt} suggested={SUGGESTED.heightFt}
              onChangeText={heightFt => update({ heightFt })}
            />
            <NumberField
              label="Height, inches" unit="in" whole maxLength={2}
              value={form.heightIn} suggested={form.heightFt ? '0' : SUGGESTED.heightIn}
              onChangeText={heightIn => update({ heightIn })}
            />
          </>
        )}
      </NumberRow>
      <NumberRow
        label="Body fat" sub="Skip it if you are not sure"
        onStep={by => update({ bodyFat: stepNumber(form.bodyFat, SUGGESTED.bodyFat, by, ...BODY_FAT) })}
      >
        <NumberField
          label="Body fat in percent" unit="%" maxLength={4}
          value={form.bodyFat} suggested={SUGGESTED.bodyFat}
          onChangeText={bodyFat => update({ bodyFat })}
        />
      </NumberRow>
    </View>
  );
}

// ─── Goal and activity level ───────────────────────────────────────────────────

function Options({ label, options, picked, onPick }: {
  label: string; options: readonly Option[]; picked: string | null; onPick: (id: string) => void;
}) {
  return (
    <View style={{ gap: 9 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map(o => <Choice key={o.id} title={o.label} sub={o.sub} selected={picked === o.id} onPress={() => onPick(o.id)} />)}
    </View>
  );
}

export function GoalStep({ form, update }: StepProps) {
  return (
    <View>
      <Intro title="Your main goal" sub="Pick the one that matters most right now." />
      <Options label="Main goal" options={GOALS} picked={form.goal} onPick={goal => update({ goal })} />
    </View>
  );
}

export function ActivityStep({ form, update }: StepProps) {
  return (
    <View>
      <Intro title="How active are you?" sub="Your targets match how much you move." />
      <Options label="Activity level" options={ACTIVITY_LEVELS} picked={form.activityLevel} onPick={activityLevel => update({ activityLevel })} />
    </View>
  );
}
