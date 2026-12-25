/**
 * The end of setup: your name, your Redy pass and the daily targets. When they
 * can't be worked out yet it says exactly what is missing and offers the step to add it.
 */

import { router } from 'expo-router';
import { Text, useWindowDimensions, View } from 'react-native';

import { Pass } from '@/components/auth/Pass';
import { Split } from '@/components/food/Macros';
import { Button, Txt } from '@/components/ui';
import { Big, BigName, Three } from '@/components/ui/figures';
import { fitLine } from '@/lib/bigNumber';
import { DEFAULT_TARGETS } from '@/lib/nutritionTargets';
import { font, layout, makeStyles, useTheme } from '@/theme';
import { AGE_MAX, AGE_MIN, targetsFor, type Macros, type MissingForTargets, type OnboardingForm } from './form';

const MISSING: Record<MissingForTargets, { text: string; action: string }> = {
  weight: { text: 'Add your current weight to see your daily targets.', action: 'Add your weight' },
  age: { text: `Enter an age between ${AGE_MIN} and ${AGE_MAX} to see your daily targets.`, action: 'Fix your age' },
  height: { text: 'Add your height to see your daily targets.', action: 'Add your height' },
  goal: { text: 'Pick a main goal to see your daily targets.', action: 'Pick a goal' },
  activity: { text: 'Pick an activity level to see your daily targets.', action: 'Pick an activity level' },
};

const TITLE = 92;
const LINE = 0.84;
/** A name this wide still leaves room for the pass beside it. */
const NAME_BESIDE_PASS = 186;

function Title({ name }: { name: string }) {
  const room = useWindowDimensions().width - layout.screenPad * 2;
  const size = fitLine(name, room, TITLE);
  // Next to a short name. A longer one has the line to itself, and a smaller pass at the end of the line above it.
  const beside = fitLine(name, NAME_BESIDE_PASS, TITLE) === TITLE;
  const place = beside
    ? { top: 82, left: room - 161, scale: 0.54 }
    : { top: TITLE * LINE - 8, left: room - 134, scale: 0.42 };
  return (
    <View>
      <BigName size={TITLE} endSize={size} line={LINE} end={name} maxFontSizeMultiplier={1}>
        {/* The comma would hang into a longer name */}
        {beside ? "You're Redy," : "You're Redy"}
      </BigName>
      <Pass note="Level 1" name={name} tilt={-8} {...place} />
    </View>
  );
}

function Targets({ macros }: { macros: Macros }) {
  const { c } = useTheme();
  return (
    <>
      <View accessible accessibilityLabel={`${macros.cals} calories a day`} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <Big size={96} black line={LINE} color={c.accent} style={{ marginLeft: -3 }}>{macros.cals.toLocaleString()}</Big>
        <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: font.bold, fontSize: 20, lineHeight: 24, marginBottom: -2, color: c.textSoft }}>cal a day</Text>
      </View>
      <View style={{ marginTop: 17, marginBottom: 20 }}>
        <Three
          items={[
            { value: macros.prot, unit: 'g', label: 'Protein', color: c.violet },
            { value: macros.carbs, unit: 'g', label: 'Carbs', color: c.sky },
            { value: macros.fat, unit: 'g', label: 'Fat', color: c.orange },
          ]}
        />
      </View>
      <Split of={{ protein: macros.prot, carbs: macros.carbs, fat: macros.fat }} height={9} />
    </>
  );
}

export function SummaryStep({ form, onFix }: {
  form: OnboardingForm;
  /** Go back to the step where the missing answer is asked. */
  onFix: (missing: MissingForTargets) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const result = targetsFor(form);

  return (
    <View>
      <Title name={form.name.trim().split(/\s+/)[0]} />
      <View style={s.targets}>
        {'macros' in result ? <Targets macros={result.macros} /> : (
          <View style={{ gap: 12 }}>
            <Txt variant="bodyStrong" accessibilityLiveRegion="polite">{MISSING[result.missing].text}</Txt>
            <Txt variant="sub" tone="muted">Until then Redy uses a standard {DEFAULT_TARGETS.kcal.toLocaleString()} cal target.</Txt>
            <Button label={MISSING[result.missing].action} variant="outline" haptic="select" onPress={() => onFix(result.missing)} />
          </View>
        )}
      </View>
      <Txt variant="sub" tone="muted" style={s.note}>
        These are estimates, not medical advice. Check with a doctor before a new plan if you have a health condition.
        By continuing you agree to how Redy uses your health details in the{' '}
        <Text accessibilityRole="link" onPress={() => router.push('/privacy')} style={{ color: c.text, textDecorationLine: 'underline' }}>Privacy Policy</Text>.
      </Txt>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  targets: { borderTopWidth: 1, borderTopColor: c.meterOff, marginTop: 21, paddingTop: 16 },
  note: { lineHeight: 21, marginTop: 19, marginBottom: 2 },
}));
