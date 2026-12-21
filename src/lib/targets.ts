/**
 * Daily energy and macro targets.
 *
 * Uses the Mifflin-St Jeor equation for resting energy, multiplied by an
 * activity factor, then adjusted for the user's goal. These are general
 * estimates for healthy adults, not medical advice, and the user can edit
 * every number afterwards.
 */

import { kcalToKj } from './energy.ts';

export type Sex = 'female' | 'male' | 'unspecified';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very';
export type Goal = 'lose' | 'maintain' | 'gain';

export interface BodyStats {
  sex: Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  goal: Goal;
}

export interface DailyTargets {
  energyKj: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
};

/** kcal per day added to or removed from maintenance for each goal. */
export const GOAL_ADJUSTMENT_KCAL: Record<Goal, number> = {
  lose: -500,
  maintain: 0,
  gain: 300,
};

/** Never suggest a target below this, whatever the inputs. */
export const MIN_ENERGY_KCAL = 1200;

const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

/** Resting energy (kcal/day), Mifflin-St Jeor. */
export function restingEnergyKcal(s: Pick<BodyStats, 'sex' | 'ageYears' | 'heightCm' | 'weightKg'>): number {
  const base = 10 * s.weightKg + 6.25 * s.heightCm - 5 * s.ageYears;
  // "unspecified" uses the midpoint of the two sex constants (+5 and -161).
  const sexConstant = s.sex === 'male' ? 5 : s.sex === 'female' ? -161 : -78;
  return base + sexConstant;
}

export function calculateTargets(s: BodyStats): DailyTargets {
  const maintenance = restingEnergyKcal(s) * ACTIVITY_FACTORS[s.activity];
  const energyKcal = Math.max(MIN_ENERGY_KCAL, maintenance + GOAL_ADJUSTMENT_KCAL[s.goal]);

  // Protein: 1.6 g per kg when changing weight, 1.2 g per kg to maintain,
  // capped at 35% of energy. Fat: 30% of energy. Carbs: whatever is left.
  const proteinPerKg = s.goal === 'maintain' ? 1.2 : 1.6;
  const proteinG = Math.min(s.weightKg * proteinPerKg, (energyKcal * 0.35) / KCAL_PER_G.protein);
  const fatG = (energyKcal * 0.3) / KCAL_PER_G.fat;
  const carbsKcal = energyKcal - proteinG * KCAL_PER_G.protein - fatG * KCAL_PER_G.fat;
  const carbsG = Math.max(0, carbsKcal / KCAL_PER_G.carbs);

  return {
    energyKj: Math.round(kcalToKj(energyKcal)),
    proteinG: Math.round(proteinG),
    carbsG: Math.round(carbsG),
    fatG: Math.round(fatG),
  };
}

/* ---- Unit helpers for onboarding (everything is stored in metric) ---- */

export const LB_PER_KG = 2.20462;
export const CM_PER_INCH = 2.54;

export const lbToKg = (lb: number) => lb / LB_PER_KG;
export const kgToLb = (kg: number) => kg * LB_PER_KG;
export const feetInchesToCm = (feet: number, inches: number) => (feet * 12 + inches) * CM_PER_INCH;
