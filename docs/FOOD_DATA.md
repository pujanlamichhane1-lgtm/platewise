# Food data plan

Platewise's promise is simple: **AI can help you log, but the nutrition numbers always come from a real food database.** This page explains which databases we use, how they fit together for a global launch, and the rules that keep the data honest.

## The three sources

| Source | What it covers | Licence | Trust level in the app |
| --- | --- | --- | --- |
| **USDA FoodData Central** (fdc.nal.usda.gov) | Generic foods worldwide baseline: fruit, vegetables, meat, grains, dairy, cooked dishes. US branded foods too. | Public domain (CC0). Credit appreciated. | **Verified** |
| **Open Food Facts** (openfoodfacts.org) | Packaged products with barcodes, in 150+ countries. Crowd-sourced, so quality varies by country. | Database: ODbL (share-alike). Images: CC BY-SA. | **Estimated** until checked |
| **FSANZ Australian Food Composition Database** (foodstandards.gov.au) | Australian and NZ generic foods, measured in kJ. | CC BY-SA 3.0 AU plus the FSANZ data user licence. | **Verified** |

The starter list inside the app (`src/lib/foods.ts`) is 16 common foods with rounded USDA values, so the app works before any import. It will be replaced by the real import.

### How they combine

1. **Search** looks in our own `foods` table. Results for the user's country come first (`country_codes`), then generic foods.
2. **Barcode scan** normalises the code (see below), looks in our `foods` table, and if it's not there asks Open Food Facts. A good answer is saved into our table so the next person gets it instantly.
3. **Nothing found?** The user can photograph the nutrition label to add the product. It's saved as a `user` food, marked estimated.
4. Later, other national databases can be added the same way (for example the UK's CoFID, Canada's CNF, or India's IFCT), each as a new `food_source` value.

## Rules that keep the data honest

- **Verified vs estimated.** Every diary entry stores `data_quality`. Only foods from curated government databases (USDA, FSANZ, and future national databases) are `verified`. Open Food Facts, user-added foods and anything an AI produced without a confirmed database match are `estimated`. The database itself refuses an AI entry marked verified unless it's linked to a food row.
- **Snapshots.** When you log a food, its numbers are copied into the diary entry. Fixing or re-importing a food later never changes anyone's past days.
- **AI never invents numbers.** The AI step (later stage) only turns a photo, voice note or label into *food names and amounts*. Those are then matched against the `foods` table and shown on the confirm screen before anything is saved.
- **kJ inside, kcal or kJ outside.** All energy is stored in kilojoules. The display unit defaults by region (kJ in Australia and New Zealand, kcal elsewhere) and can be switched in Settings.

## Barcode normalisation

The same product can arrive as UPC-A (12 digits), EAN-13 (13 digits), GTIN-14, EAN-8 or the short UPC-E, with or without leading zeros. If we stored them as scanned, one product would end up as several rows and lookups would miss.

So every barcode becomes **one canonical form: GTIN-14**, 14 digits padded with leading zeros, after checking its check digit.

| Scanned | Stored |
| --- | --- |
| `036000291452` (UPC-A) | `00036000291452` |
| `0036000291452` (EAN-13) | `00036000291452` |
| `36000291452` (lost a zero) | `00036000291452` |
| `04252614` (UPC-E) | `00042100005264` |
| `4006381333932` (bad check digit) | rejected |

This logic exists twice and must stay identical: `src/lib/barcode.ts` (app, with tests in `barcode.test.ts`) and `normalize_barcode()` in the database migration, which also runs automatically on every insert into `foods`.

## Licence obligations before launch

- **Open Food Facts (ODbL):** show attribution in the app (Settings already does), and if we publish or share a database *derived* from Open Food Facts, it must also be ODbL. Keeping OFF rows tagged `source = 'off'` lets us honour this.
- **FSANZ (CC BY-SA 3.0 AU):** credit FSANZ and the database name, link to the licence, say if we changed the data, don't imply FSANZ endorses Platewise, and pass on FSANZ's note that the data is Australian and may not suit other countries. The share-alike term applies to the FSANZ-derived data we distribute.
- **USDA:** no restrictions. We credit it anyway.
- Re-read each licence before launch; this table is a summary, not legal advice.

## Import jobs (next stage)

These run on a computer or as a scheduled job, never inside the app, and use the Supabase *service role* key (which bypasses the safety rules, so it must stay secret).

1. **USDA:** download the Foundation and SR Legacy CSV files from FoodData Central, map nutrient IDs (energy, protein, carbohydrate, fat, fibre, sugars, saturated fat, sodium) to our columns, convert kcal to kJ where needed, insert with `source = 'usda'`, `verified = true`.
2. **FSANZ:** download the AFCD release files, insert with `source = 'fsanz'`, `verified = true`, `country_codes = {AU,NZ}`.
3. **Open Food Facts:** don't bulk-import at first. Fetch on demand by barcode and cache, which keeps the table small and fresh.
