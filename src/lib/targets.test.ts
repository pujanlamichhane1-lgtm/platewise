import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateTargets, restingEnergyKcal, MIN_ENERGY_KCAL } from './targets.ts';
import { kjToKcal } from './energy.ts';

test('Mifflin-St Jeor resting energy', () => {
  // 10*70 + 6.25*175 - 5*30 + 5 = 1648.75
  assert.equal(restingEnergyKcal({ sex: 'male', ageYears: 30, heightCm: 175, weightKg: 70 }), 1648.75);
  // 10*60 + 6.25*165 - 5*30 - 161 = 1320.25
  assert.equal(restingEnergyKcal({ sex: 'female', ageYears: 30, heightCm: 165, weightKg: 60 }), 1320.25);
});

test('macros add up to the energy target', () => {
  const t = calculateTargets({ sex: 'female', ageYears: 30, heightCm: 165, weightKg: 60, activity: 'moderate', goal: 'maintain' });
  const macroKcal = t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9;
  assert.ok(Math.abs(macroKcal - kjToKcal(t.energyKj)) < 15);
});

test('never below the minimum', () => {
  const t = calculateTargets({ sex: 'female', ageYears: 80, heightCm: 145, weightKg: 40, activity: 'sedentary', goal: 'lose' });
  assert.ok(Math.round(kjToKcal(t.energyKj)) >= MIN_ENERGY_KCAL);
});
