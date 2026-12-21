/**
 * Energy units.
 *
 * Platewise stores every energy value in kilojoules (kJ), the SI unit, and only
 * converts to kilocalories (kcal, the "Calories" on most labels) for display.
 * Storing one unit means a user can flip the toggle at any time without their
 * history changing.
 */

export type EnergyUnit = 'kJ' | 'kcal';

/** 1 kcal = 4.184 kJ (the thermochemical calorie used on food labels). */
export const KJ_PER_KCAL = 4.184;

export function kcalToKj(kcal: number): number {
  return kcal * KJ_PER_KCAL;
}

export function kjToKcal(kj: number): number {
  return kj / KJ_PER_KCAL;
}

/** Convert a stored kJ value into the user's chosen unit, rounded for display. */
export function displayEnergy(kj: number, unit: EnergyUnit): number {
  return Math.round(unit === 'kJ' ? kj : kjToKcal(kj));
}

/** "1,234 kcal" style label. */
export function formatEnergy(kj: number, unit: EnergyUnit): string {
  return `${displayEnergy(kj, unit).toLocaleString()} ${unit === 'kJ' ? 'kJ' : 'kcal'}`;
}

/**
 * Countries where kilojoules are the everyday unit on food labels.
 * Everyone else starts on kcal. Users can always change it in Settings.
 */
const KJ_FIRST_REGIONS = new Set(['AU', 'NZ']);

export function defaultEnergyUnitForRegion(regionCode: string | null | undefined): EnergyUnit {
  return regionCode && KJ_FIRST_REGIONS.has(regionCode.toUpperCase()) ? 'kJ' : 'kcal';
}
