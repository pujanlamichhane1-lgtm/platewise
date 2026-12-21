/**
 * Converting between the app's shapes and the Supabase table rows.
 * Kept free of any app or network code so it can be unit-tested.
 */

import type { EnergyUnit } from './energy.ts';
import type { FoodSource } from './foods.ts';
import type { ActivityLevel, Goal, Sex } from './targets.ts';

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type LogMethod = 'search' | 'barcode' | 'quick_add' | 'ai_photo' | 'ai_voice' | 'ai_label';

export interface Profile {
  energyUnit: EnergyUnit;
  weightUnit: 'kg' | 'lb';
  heightUnit: 'cm' | 'ft';
  sex: Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  goal: Goal;
  targets: { energyKj: number; proteinG: number; carbsG: number; fatG: number };
}

/**
 * One logged food. The nutrition values are a *snapshot* taken when it was
 * logged, so later changes to the food database never rewrite history.
 */
export interface DiaryEntry {
  id: string;
  /** Local calendar date, YYYY-MM-DD */
  date: string;
  meal: Meal;
  method?: LogMethod;
  foodName: string;
  brand?: string;
  source: FoodSource;
  sourceId: string;
  barcode?: string;
  grams: number;
  energyKj: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  /** verified = from a curated database; estimated = anything else (community data, AI, user) */
  dataQuality: 'verified' | 'estimated';
  loggedAt: string;
  /** false until this entry has been saved to the cloud. Local only, never uploaded. */
  synced?: boolean;
}

/** Columns of public.profiles that the app reads and writes. */
export interface ProfileRow {
  energy_unit: EnergyUnit;
  weight_unit: 'kg' | 'lb';
  height_unit: 'cm' | 'ft';
  sex: Sex | null;
  birth_year: number | null;
  height_cm: number | string | null;
  activity: ActivityLevel | null;
  goal: Goal | null;
  target_energy_kj: number | null;
  target_protein_g: number | null;
  target_carbs_g: number | null;
  target_fat_g: number | null;
  region_code?: string | null;
  timezone?: string | null;
  onboarded_at: string | null;
}

/** Columns of public.diary_entries. */
export interface DiaryRow {
  id: string;
  user_id: string;
  entry_date: string;
  meal: Meal;
  method: LogMethod;
  food_name: string;
  brand: string | null;
  source: FoodSource | null;
  source_id: string | null;
  barcode: string | null;
  grams: number | string;
  energy_kj: number | string;
  protein_g: number | string;
  carbs_g: number | string;
  fat_g: number | string;
  fiber_g: number | string | null;
  data_quality: 'verified' | 'estimated';
  created_at: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID_RE.test(s);

/** Postgres numeric columns can arrive as strings; turn them into numbers. */
const n = (v: number | string | null | undefined): number => (v === null || v === undefined ? 0 : Number(v));
const round2 = (v: number) => Math.round(v * 100) / 100;

export function profileToRow(p: Profile, now = new Date()): ProfileRow {
  return {
    energy_unit: p.energyUnit,
    weight_unit: p.weightUnit,
    height_unit: p.heightUnit,
    sex: p.sex,
    // We ask for age, the database keeps birth year so age stays correct over time.
    birth_year: now.getFullYear() - Math.round(p.ageYears),
    height_cm: Math.round(p.heightCm * 10) / 10,
    activity: p.activity,
    goal: p.goal,
    target_energy_kj: Math.round(p.targets.energyKj),
    target_protein_g: Math.round(p.targets.proteinG),
    target_carbs_g: Math.round(p.targets.carbsG),
    target_fat_g: Math.round(p.targets.fatG),
    onboarded_at: now.toISOString(),
  };
}

/**
 * Turn a profile row back into a Profile. Returns null if the person has
 * signed up but not finished onboarding yet.
 */
export function rowToProfile(row: ProfileRow, latestWeightKg: number | null, now = new Date()): Profile | null {
  if (
    !row.onboarded_at ||
    row.birth_year === null ||
    row.height_cm === null ||
    row.activity === null ||
    row.goal === null ||
    row.target_energy_kj === null ||
    latestWeightKg === null
  ) {
    return null;
  }
  return {
    energyUnit: row.energy_unit,
    weightUnit: row.weight_unit,
    heightUnit: row.height_unit,
    sex: row.sex ?? 'unspecified',
    ageYears: now.getFullYear() - row.birth_year,
    heightCm: n(row.height_cm),
    weightKg: latestWeightKg,
    activity: row.activity,
    goal: row.goal,
    targets: {
      energyKj: row.target_energy_kj,
      proteinG: row.target_protein_g ?? 0,
      carbsG: row.target_carbs_g ?? 0,
      fatG: row.target_fat_g ?? 0,
    },
  };
}

export function entryToRow(e: DiaryEntry, userId: string): DiaryRow {
  if (!isUuid(e.id)) throw new Error(`Diary entry id must be a UUID before upload: ${e.id}`);
  return {
    id: e.id,
    user_id: userId,
    entry_date: e.date,
    meal: e.meal,
    method: e.method ?? (e.barcode ? 'barcode' : 'search'),
    food_name: e.foodName,
    brand: e.brand ?? null,
    source: e.source,
    source_id: e.sourceId,
    barcode: e.barcode ?? null,
    grams: round2(e.grams),
    energy_kj: round2(e.energyKj),
    protein_g: round2(e.proteinG),
    carbs_g: round2(e.carbsG),
    fat_g: round2(e.fatG),
    fiber_g: e.fiberG === undefined ? null : round2(e.fiberG),
    data_quality: e.dataQuality,
    created_at: e.loggedAt,
  };
}

export function rowToEntry(r: DiaryRow): DiaryEntry {
  return {
    id: r.id,
    date: r.entry_date,
    meal: r.meal,
    method: r.method,
    foodName: r.food_name,
    brand: r.brand ?? undefined,
    source: r.source ?? 'user',
    sourceId: r.source_id ?? '',
    barcode: r.barcode ?? undefined,
    grams: n(r.grams),
    energyKj: n(r.energy_kj),
    proteinG: n(r.protein_g),
    carbsG: n(r.carbs_g),
    fatG: n(r.fat_g),
    fiberG: r.fiber_g === null ? undefined : n(r.fiber_g),
    dataQuality: r.data_quality,
    loggedAt: r.created_at,
    synced: true,
  };
}

/**
 * Combine what the cloud has with what this phone hasn't uploaded yet.
 * Cloud rows win for anything already synced; unsynced local entries are
 * kept; entries waiting to be deleted are dropped.
 */
export function mergeDiary(cloud: DiaryEntry[], local: DiaryEntry[], pendingDeletes: string[]): DiaryEntry[] {
  const deleted = new Set(pendingDeletes);
  const byId = new Map<string, DiaryEntry>();
  for (const e of cloud) if (!deleted.has(e.id)) byId.set(e.id, e);
  for (const e of local) if (!e.synced && !deleted.has(e.id)) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
}
