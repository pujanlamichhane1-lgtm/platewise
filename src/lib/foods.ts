/**
 * Food records and where they come from.
 *
 * Nutrition numbers in Platewise always come from a food database, never from
 * an AI guess. Each food remembers its source, so the app can tell the user how
 * much to trust it:
 *
 *   usda   USDA FoodData Central (generic foods, worldwide baseline). Verified.
 *   fsanz  Australian Food Composition Database (FSANZ). Verified.
 *   off    Open Food Facts (packaged products, crowd-sourced). Not verified.
 *   user   Added by a user, e.g. from a label scan. Not verified.
 */

import { kcalToKj } from './energy.ts';
import { lookupVariants, normalizeBarcode } from './barcode.ts';

export type FoodSource = 'usda' | 'fsanz' | 'off' | 'user';

export interface Nutrients {
  energyKj: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
}

export interface Serving {
  label: string;
  grams: number;
}

export interface Food {
  id: string;
  name: string;
  brand?: string;
  source: FoodSource;
  sourceId: string;
  /** Canonical GTIN-14, see barcode.ts */
  barcode?: string;
  /** True only for curated government databases. */
  verified: boolean;
  per100g: Nutrients;
  servings: Serving[];
}

/** Nutrients for a given weight, scaled from the per-100 g values. */
export function nutrientsFor(food: Food, grams: number): Nutrients {
  const f = grams / 100;
  const n = food.per100g;
  return {
    energyKj: n.energyKj * f,
    proteinG: n.proteinG * f,
    carbsG: n.carbsG * f,
    fatG: n.fatG * f,
    fiberG: n.fiberG === undefined ? undefined : n.fiberG * f,
  };
}

/* ------------------------------------------------------------------ */
/* Starter foods                                                      */
/* ------------------------------------------------------------------ */

type Row = [id: string, name: string, kcal: number, p: number, c: number, f: number, fiber: number, servings: Serving[]];

/**
 * A small built-in list so the app works before the real database is loaded.
 * Values are per 100 g, taken from USDA FoodData Central (SR Legacy) and
 * rounded. They are replaced by the full import described in docs/FOOD_DATA.md.
 */
const STARTER_ROWS: Row[] = [
  ['apple', 'Apple, raw, with skin', 52, 0.3, 13.8, 0.2, 2.4, [{ label: '1 medium', grams: 182 }]],
  ['banana', 'Banana, raw', 89, 1.1, 22.8, 0.3, 2.6, [{ label: '1 medium', grams: 118 }]],
  ['avocado', 'Avocado, raw', 160, 2.0, 8.5, 14.7, 6.7, [{ label: '1/2 fruit', grams: 100 }]],
  ['broccoli', 'Broccoli, raw', 34, 2.8, 6.6, 0.4, 2.6, [{ label: '1 cup chopped', grams: 91 }]],
  ['egg', 'Egg, whole, raw', 143, 12.6, 0.7, 9.5, 0, [{ label: '1 large', grams: 50 }]],
  ['chicken-breast', 'Chicken breast, skinless, roasted', 165, 31.0, 0, 3.6, 0, [{ label: '1 palm-sized piece', grams: 120 }]],
  ['salmon', 'Salmon, Atlantic, farmed, raw', 208, 20.4, 0, 13.4, 0, [{ label: '1 fillet', grams: 150 }]],
  ['rice-white', 'Rice, white, long-grain, cooked', 130, 2.7, 28.2, 0.3, 0.4, [{ label: '1 cup', grams: 158 }]],
  ['oats', 'Oats, rolled, dry', 389, 16.9, 66.3, 6.9, 10.6, [{ label: '1/2 cup', grams: 40 }]],
  ['milk-whole', 'Milk, whole (3.25% fat)', 61, 3.2, 4.8, 3.3, 0, [{ label: '1 cup', grams: 244 }]],
  ['yogurt-greek', 'Greek yogurt, plain, non-fat', 59, 10.2, 3.6, 0.4, 0, [{ label: '1 small tub', grams: 170 }]],
  ['almonds', 'Almonds', 579, 21.2, 21.6, 49.9, 12.5, [{ label: '1 handful', grams: 28 }]],
  ['olive-oil', 'Olive oil', 884, 0, 0, 100, 0, [{ label: '1 tablespoon', grams: 13.5 }]],
  ['bread-wholemeal', 'Bread, whole-wheat', 247, 13.0, 41.3, 3.4, 6.8, [{ label: '1 slice', grams: 32 }]],
  ['lentils', 'Lentils, boiled', 116, 9.0, 20.1, 0.4, 7.9, [{ label: '1 cup', grams: 198 }]],
  ['potato', 'Potato, boiled, without skin', 86, 1.7, 20.0, 0.1, 1.8, [{ label: '1 medium', grams: 167 }]],
];

export const STARTER_FOODS: Food[] = STARTER_ROWS.map(([id, name, kcal, p, c, f, fiber, servings]) => ({
  id: `usda:${id}`,
  name,
  source: 'usda',
  sourceId: id,
  verified: true,
  per100g: { energyKj: Math.round(kcalToKj(kcal)), proteinG: p, carbsG: c, fatG: f, fiberG: fiber },
  servings,
}));

export function searchStarterFoods(query: string): Food[] {
  const q = query.trim().toLowerCase();
  if (!q) return STARTER_FOODS;
  const words = q.split(/\s+/);
  return STARTER_FOODS.filter((food) => words.every((w) => food.name.toLowerCase().includes(w)));
}

/* ------------------------------------------------------------------ */
/* Open Food Facts barcode lookup                                     */
/* ------------------------------------------------------------------ */

const OFF_FIELDS = 'code,product_name,brands,nutriments,serving_quantity,serving_size';
// Open Food Facts asks every app to identify itself.
const OFF_USER_AGENT = 'Platewise/0.1 (https://github.com/pujanlamichhane1-lgtm/platewise)';

interface OffProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_quantity?: number | string;
  serving_size?: string;
  nutriments?: Record<string, number | string | undefined>;
}

function num(v: number | string | undefined): number | undefined {
  if (v === undefined || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/** Convert an Open Food Facts product into a Platewise Food, or null if it lacks nutrition data. */
export function foodFromOpenFoodFacts(p: OffProduct, gtin14: string): Food | null {
  const n = p.nutriments ?? {};
  const kj = num(n['energy-kj_100g']) ?? (num(n['energy-kcal_100g']) !== undefined ? kcalToKj(num(n['energy-kcal_100g'])!) : undefined);
  const protein = num(n['proteins_100g']);
  const carbs = num(n['carbohydrates_100g']);
  const fat = num(n['fat_100g']);
  if (kj === undefined || protein === undefined || carbs === undefined || fat === undefined) return null;

  const servingGrams = num(p.serving_quantity);
  return {
    id: `off:${gtin14}`,
    name: p.product_name?.trim() || 'Unnamed product',
    brand: p.brands?.split(',')[0]?.trim() || undefined,
    source: 'off',
    sourceId: p.code ?? gtin14,
    barcode: gtin14,
    verified: false,
    per100g: { energyKj: Math.round(kj), proteinG: protein, carbsG: carbs, fatG: fat, fiberG: num(n['fiber_100g']) },
    servings: servingGrams ? [{ label: p.serving_size || '1 serving', grams: servingGrams }] : [],
  };
}

export type BarcodeLookupResult =
  | { status: 'found'; food: Food }
  | { status: 'invalid' }
  | { status: 'not_found'; barcode: string }
  | { status: 'error'; message: string };

/**
 * Look a barcode up on Open Food Facts. Later this moves behind our own
 * Supabase "foods" table, which caches results and holds user-added products.
 */
export async function lookupBarcode(raw: string): Promise<BarcodeLookupResult> {
  const gtin14 = normalizeBarcode(raw);
  if (!gtin14) return { status: 'invalid' };

  try {
    for (const code of lookupVariants(gtin14)) {
      const res = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`,
        { headers: { 'User-Agent': OFF_USER_AGENT } },
      );
      if (!res.ok) continue;
      const json = (await res.json()) as { status?: number; product?: OffProduct };
      if (json.status === 1 && json.product) {
        const food = foodFromOpenFoodFacts(json.product, gtin14);
        if (food) return { status: 'found', food };
      }
    }
    return { status: 'not_found', barcode: gtin14 };
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}
