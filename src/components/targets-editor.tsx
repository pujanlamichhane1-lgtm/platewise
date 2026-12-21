import { useState } from 'react';
import { View } from 'react-native';

import { Field, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { displayEnergy, kcalToKj, type EnergyUnit } from '@/lib/energy';
import { toNumber } from '@/lib/parse';
import type { DailyTargets } from '@/lib/targets';

/** Shows the suggested daily targets and lets the user edit them. Shared with Settings. */
export function TargetsEditor({
  unit,
  targets,
  onChange,
}: {
  unit: EnergyUnit;
  targets: DailyTargets;
  onChange: (t: DailyTargets) => void;
}) {
  const [energyText, setEnergyText] = useState(String(displayEnergy(targets.energyKj, unit)));

  const setEnergy = (text: string) => {
    setEnergyText(text);
    const n = toNumber(text);
    if (n > 0) onChange({ ...targets, energyKj: Math.round(unit === 'kJ' ? n : kcalToKj(n)) });
  };
  const setMacro = (key: 'proteinG' | 'carbsG' | 'fatG') => (text: string) => {
    const n = toNumber(text);
    if (n >= 0) onChange({ ...targets, [key]: Math.round(n) });
  };

  return (
    <>
      <T variant="title">Your daily targets</T>
      <T variant="muted">A starting point based on your answers. Adjust anything you like.</T>
      <Field label="Energy" suffix={unit} keyboardType="number-pad" value={energyText} onChangeText={setEnergy} />
      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Field label="Protein" suffix="g" keyboardType="number-pad" defaultValue={String(targets.proteinG)} onChangeText={setMacro('proteinG')} />
        <Field label="Carbs" suffix="g" keyboardType="number-pad" defaultValue={String(targets.carbsG)} onChangeText={setMacro('carbsG')} />
        <Field label="Fat" suffix="g" keyboardType="number-pad" defaultValue={String(targets.fatG)} onChangeText={setMacro('fatG')} />
      </View>
    </>
  );
}
