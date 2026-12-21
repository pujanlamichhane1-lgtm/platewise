/**
 * Onboarding: units, body stats, activity and goal, then suggested targets
 * the user can adjust before saving.
 */

import { getLocales } from 'expo-localization';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, ChoiceList, Field, Screen, Segmented, T } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { TargetsEditor } from '@/components/targets-editor';
import { defaultEnergyUnitForRegion, type EnergyUnit } from '@/lib/energy';
import {
  calculateTargets,
  feetInchesToCm,
  lbToKg,
  type ActivityLevel,
  type DailyTargets,
  type Goal,
  type Sex,
} from '@/lib/targets';
import { toNumber } from '@/lib/parse';
import { isCloudConfigured } from '@/lib/supabase';
import { useApp } from '@/state/app-store';

const STEPS = ['welcome', 'units', 'body', 'activity', 'goal', 'targets'] as const;
type Step = (typeof STEPS)[number];

function localeDefaults() {
  const locale = getLocales()[0];
  const usesImperial = locale?.measurementSystem === 'us';
  return {
    energyUnit: defaultEnergyUnitForRegion(locale?.regionCode),
    weightUnit: (usesImperial || locale?.measurementSystem === 'uk' ? 'lb' : 'kg') as 'kg' | 'lb',
    heightUnit: (usesImperial ? 'ft' : 'cm') as 'cm' | 'ft',
  };
}


export default function OnboardingScreen() {
  const { saveProfile } = useApp();
  const defaults = useMemo(localeDefaults, []);

  const [step, setStep] = useState<Step>('welcome');
  const [energyUnit, setEnergyUnit] = useState<EnergyUnit>(defaults.energyUnit);
  const [weightUnit, setWeightUnit] = useState(defaults.weightUnit);
  const [heightUnit, setHeightUnit] = useState(defaults.heightUnit);

  const [sex, setSex] = useState<Sex>('unspecified');
  const [age, setAge] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [heightFt, setHeightFt] = useState('');
  const [heightIn, setHeightIn] = useState('');
  const [weight, setWeight] = useState('');
  const [activity, setActivity] = useState<ActivityLevel>('light');
  const [goal, setGoal] = useState<Goal>('maintain');
  const [targets, setTargets] = useState<DailyTargets | null>(null);

  const stats = {
    ageYears: toNumber(age),
    heightCm: heightUnit === 'cm' ? toNumber(heightCm) : feetInchesToCm(toNumber(heightFt), toNumber(heightIn || '0')),
    weightKg: weightUnit === 'kg' ? toNumber(weight) : lbToKg(toNumber(weight)),
  };
  const bodyValid =
    stats.ageYears >= 18 && stats.ageYears <= 100 &&
    stats.heightCm >= 120 && stats.heightCm <= 230 &&
    stats.weightKg >= 35 && stats.weightKg <= 300;

  const next = () => {
    const i = STEPS.indexOf(step);
    const nextStep = STEPS[i + 1];
    if (nextStep === 'targets') {
      setTargets(calculateTargets({ sex, activity, goal, ...stats }));
    }
    setStep(nextStep);
  };
  const back = () => setStep(STEPS[Math.max(0, STEPS.indexOf(step) - 1)]);

  const finish = async () => {
    if (!targets) return;
    await saveProfile({ energyUnit, weightUnit, heightUnit, sex, activity, goal, targets, ...stats });
    router.replace('/');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }} edges={['top']}>
      <Screen>
        {step !== 'welcome' && (
          <T variant="small">
            Step {STEPS.indexOf(step)} of {STEPS.length - 1}
          </T>
        )}

        {step === 'welcome' && (
          <View style={{ gap: Spacing.md, paddingTop: Spacing.xl }}>
            <T variant="title" style={{ color: Colors.brand }}>Platewise</T>
            <T variant="heading">Know what's on your plate.</T>
            <T variant="muted">
              Log meals by search or barcode. Nutrition numbers come from trusted food databases, and every entry shows
              whether it is verified or estimated.
            </T>
            <Card>
              <T variant="small">
                Platewise gives general nutrition information for healthy adults. It is not medical advice and is not a
                medical device. Talk to a doctor or dietitian before making big changes, especially if you are pregnant,
                under 18, or managing a health condition.
              </T>
            </Card>
            <Button label="Get started" onPress={next} />
            {isCloudConfigured ? (
              <Button label="I already have an account" kind="secondary" onPress={() => router.push('/sign-in')} />
            ) : null}
          </View>
        )}

        {step === 'units' && (
          <>
            <T variant="title">Your units</T>
            <T variant="muted">We picked these from your phone's region. You can change them any time in Settings.</T>
            <T variant="heading">Energy</T>
            <Segmented
              value={energyUnit}
              onChange={setEnergyUnit}
              options={[
                { value: 'kcal', label: 'Calories (kcal)' },
                { value: 'kJ', label: 'Kilojoules (kJ)' },
              ]}
            />
            <T variant="heading">Weight</T>
            <Segmented
              value={weightUnit}
              onChange={setWeightUnit}
              options={[
                { value: 'kg', label: 'kg' },
                { value: 'lb', label: 'lb' },
              ]}
            />
            <T variant="heading">Height</T>
            <Segmented
              value={heightUnit}
              onChange={setHeightUnit}
              options={[
                { value: 'cm', label: 'cm' },
                { value: 'ft', label: 'ft / in' },
              ]}
            />
          </>
        )}

        {step === 'body' && (
          <>
            <T variant="title">About you</T>
            <T variant="muted">Used only to estimate how much energy you need.</T>
            <T variant="heading">Sex</T>
            <Segmented
              value={sex}
              onChange={setSex}
              options={[
                { value: 'female', label: 'Female' },
                { value: 'male', label: 'Male' },
                { value: 'unspecified', label: 'Prefer not to say' },
              ]}
            />
            <Field label="Age" suffix="years" keyboardType="number-pad" value={age} onChangeText={setAge} placeholder="30" />
            {heightUnit === 'cm' ? (
              <Field label="Height" suffix="cm" keyboardType="decimal-pad" value={heightCm} onChangeText={setHeightCm} placeholder="170" />
            ) : (
              <View style={{ flexDirection: 'row', gap: Spacing.md }}>
                <Field label="Height" suffix="ft" keyboardType="number-pad" value={heightFt} onChangeText={setHeightFt} placeholder="5" />
                <Field label=" " suffix="in" keyboardType="number-pad" value={heightIn} onChangeText={setHeightIn} placeholder="7" />
              </View>
            )}
            <Field label="Weight" suffix={weightUnit} keyboardType="decimal-pad" value={weight} onChangeText={setWeight} placeholder={weightUnit === 'kg' ? '70' : '155'} />
            {!bodyValid && (age || weight) ? (
              <T variant="small">Platewise is for adults (18+). Please check your age, height and weight.</T>
            ) : null}
          </>
        )}

        {step === 'activity' && (
          <>
            <T variant="title">How active are you?</T>
            <ChoiceList
              value={activity}
              onChange={setActivity}
              options={[
                { value: 'sedentary', label: 'Mostly sitting', description: 'Desk job, little exercise' },
                { value: 'light', label: 'Lightly active', description: 'Walking or light exercise 1-3 days a week' },
                { value: 'moderate', label: 'Active', description: 'Exercise 3-5 days a week' },
                { value: 'very', label: 'Very active', description: 'Hard exercise or a physical job most days' },
              ]}
            />
          </>
        )}

        {step === 'goal' && (
          <>
            <T variant="title">What's your goal?</T>
            <ChoiceList
              value={goal}
              onChange={setGoal}
              options={[
                { value: 'lose', label: 'Lose weight', description: 'About 0.5 kg (1 lb) a week' },
                { value: 'maintain', label: 'Maintain weight', description: 'Eat well and stay where you are' },
                { value: 'gain', label: 'Gain weight', description: 'A gentle surplus to build up' },
              ]}
            />
          </>
        )}

        {step === 'targets' && targets && (
          <TargetsEditor unit={energyUnit} targets={targets} onChange={setTargets} />
        )}

        {step !== 'welcome' && (
          <View style={{ gap: Spacing.sm, marginTop: Spacing.md }}>
            {step === 'targets' ? (
              <Button label="Start tracking" onPress={finish} />
            ) : (
              <Button label="Continue" onPress={next} disabled={step === 'body' && !bodyValid} />
            )}
            <Button label="Back" kind="secondary" onPress={back} />
          </View>
        )}
      </Screen>
    </SafeAreaView>
  );
}
