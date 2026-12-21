# Platewise

A nutrition tracker for iPhone and Android. Log what you eat by search or barcode, and see your energy (kcal or kJ) and protein, carbs and fat against your daily targets.

**The Platewise idea:** AI can help you log food, but the nutrition numbers always come from a real food database, and every entry is labelled **Verified** or **Estimated** so you know how far to trust it.

> Platewise gives general nutrition information. It is not medical advice and is not a medical device.

---

## What works today (Stage 1)

- **Onboarding:** energy unit (kcal or kJ, picked from your phone's region), weight and height units, your details, activity level and goal. It then suggests daily targets you can edit.
- **Today screen:** energy left today, protein / carbs / fat progress bars, and your foods grouped by meal.
- **Add food:** search a starter list of 16 common foods, or scan or type a barcode to look a product up on Open Food Facts.
- **Confirm step:** pick the amount and meal, see the numbers, then add it. Each entry shows Verified or Estimated.
- **Settings:** switch kcal / kJ, edit or recalculate targets, delete all your data.
- **Database ready for the cloud:** the Supabase schema is written and tested, but the app doesn't use it yet. For now everything is saved on your phone.

Coming next: sign-in and cloud sync, the full food database, weight tracking screens, AI photo / voice / label logging, Apple Health and Health Connect, and Pro subscriptions. See [Roadmap](#roadmap).

---

## Part 1: Run the app on your phone (about 20 minutes, no coding)

You'll run Platewise on your own phone with a free app called **Expo Go**. Your computer acts as the "server" while you test.

### 1. Install the tools on your computer (one time)

1. **Node.js:** go to [nodejs.org](https://nodejs.org), download the **LTS** version, and install it with the default options.
2. **Git** (Windows only, Macs already have it): download from [git-scm.com](https://git-scm.com/download/win) and install with the default options.
3. **A code editor (optional but handy):** [Visual Studio Code](https://code.visualstudio.com).

### 2. Install Expo Go on your phone (one time)

- iPhone: search **Expo Go** in the App Store.
- Android: search **Expo Go** in the Google Play Store.

### 3. Download the Platewise code

1. Open a terminal:
   - **Mac:** press `Cmd + Space`, type **Terminal**, press Enter.
   - **Windows:** press the Windows key, type **PowerShell**, press Enter.
2. Copy and paste this line, then press Enter. It downloads the code into a folder called `platewise`:

   ```
   git clone https://github.com/pujanlamichhane1-lgtm/platewise.git
   ```

   If it asks you to sign in, sign in with your GitHub account.

3. Move into that folder:

   ```
   cd platewise
   ```

4. Install the app's building blocks. This takes a few minutes and prints a lot of text, which is normal:

   ```
   npm install
   ```

### 4. Start the app

1. Make sure your phone and computer are on the **same Wi-Fi**.
2. In the terminal, run:

   ```
   npx expo start
   ```

3. A big **QR code** appears in the terminal.
   - **iPhone:** open the normal **Camera** app, point it at the QR code, and tap the banner that appears.
   - **Android:** open **Expo Go** and tap **Scan QR code**.
4. Platewise opens on your phone. The first load takes up to a minute.

To stop the app, click in the terminal and press `Ctrl + C`. To start again later, open a terminal, run `cd platewise`, then `npx expo start`.

### If something goes wrong

| Problem | Fix |
| --- | --- |
| `npm: command not found` or `'npm' is not recognized` | Node.js isn't installed, or the terminal was open before you installed it. Close the terminal, open a new one, and try again. |
| The phone can't connect / it spins forever | Phone and computer must be on the same Wi-Fi. If they are (or you're on office or university Wi-Fi), stop with `Ctrl + C` and run `npx expo start --tunnel` instead. |
| Expo Go says the project is incompatible | Update Expo Go from the App Store or Play Store. |
| Red error screen on the phone | Take a screenshot and send it to Claude in the project chat. |

### Getting new versions of the code

When Claude makes changes, get them with:

```
cd platewise
git pull
npm install
npx expo start
```

---

## Part 2: Try it out

1. Go through onboarding. Try switching **kcal / kJ** on the units step.
2. On **Today**, tap **Add food**, search for "banana", tap it, choose an amount, and tap **Add to diary**.
3. Tap **Open barcode scanner** and scan a packaged food from your kitchen. If it's in Open Food Facts you'll see it with an **Estimated** tag.
4. Press and hold a logged food to remove it.
5. Open **Settings** to change units or targets.

---

## Part 3: Set up the cloud database (when you're ready, about 15 minutes)

The app doesn't need this yet. Do it when we start Stage 2 (sign-in and sync).

1. Create a free account at [supabase.com](https://supabase.com) and click **New project**.
2. **Name:** `platewise`. **Database password:** generate one and save it in a password manager.
3. **Region:** choose the region closest to most of your users. **You can't change this later.** For a global launch, a US East or EU (Frankfurt / London) region is a common choice. If many users are in Europe, an EU region makes privacy law (GDPR) simpler.
4. When the project is ready, open **SQL Editor** in the left menu and click **New query**.
5. Open the file [`supabase/migrations/20261221000000_initial_schema.sql`](supabase/migrations/20261221000000_initial_schema.sql) in this repo, copy **all** of it, paste it into the editor, and click **Run**. You should see "Success".
6. Go to **Project Settings → API**. Copy the **Project URL** and the **anon public** key.
7. In the `platewise` folder, make a copy of `.env.example` named `.env.local`, and paste the two values in.

   **Never** put the `service_role` key or any AI key in the app or in `.env.local`. Those go only in Supabase Edge Functions.

### What the database does

- Stores **energy in kJ** and converts for display, so switching units never changes your history.
- Saves a **snapshot** of the nutrition numbers on every diary entry, so fixing a food later never rewrites past days.
- Tags every entry **verified** or **estimated**. The database itself refuses an AI entry marked verified unless it's matched to a real food.
- **Row-level security:** each person can only ever read or change their own diary, weight and profile.
- **Account deletion** (`delete_my_account`) removes everything about that person, as Apple and Google require.
- **Data export** (`export_my_data`) returns everything as one file, for privacy laws like GDPR.
- **AI scan daily cap** (`consume_ai_scan`): 3 a day free, 50 a day Pro. You can change these numbers in the `app_limits` table.
- **Weight log** and **subscription status** tables are ready for later stages.
- **Barcodes are normalised** to one 14-digit format so each product is stored once.

---

## Food data

Generic foods come from **USDA FoodData Central** (worldwide baseline) and the **FSANZ Australian Food Composition Database**, which are marked Verified. Packaged products come from **Open Food Facts** and are marked Estimated until checked. Full plan, licence notes and barcode rules: [docs/FOOD_DATA.md](docs/FOOD_DATA.md).

---

## Roadmap

| Stage | What you get |
| --- | --- |
| **1. Foundation** (this) | Onboarding, diary, search, barcode, units, database schema |
| 2. Accounts and sync | Sign in with Apple / Google / email, diary saved to Supabase, weight tracking, data export button |
| 3. Full food database | USDA and FSANZ import, food search on the server, cache Open Food Facts results, add a product from its label |
| 4. AI logging | Photo, voice and label logging through a Supabase Edge Function, matched to the database, with the confirm step and daily cap |
| 5. Health and Pro | Apple Health and Health Connect, Pro subscription with RevenueCat |
| 6. Store launch | App icons and screenshots, privacy policy, App Store and Google Play submission with EAS |

Stages 4 and 5 need a **development build** instead of Expo Go, because they use native features Expo Go doesn't include. We'll set that up together when we get there.

---

## For developers

- Expo SDK 58, React Native, TypeScript, Expo Router. Screens are in `src/app/`, logic in `src/lib/`, state in `src/state/`.
- `npm run typecheck` checks types. `npm test` runs the unit tests for energy, targets and barcodes.
- `supabase/migrations/` holds the database schema.
- `ios/` and `android/` are generated; don't create them by hand. See `AGENTS.md`.
