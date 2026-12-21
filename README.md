# Platewise

A nutrition tracker for iPhone and Android. Log what you eat by search or barcode, and see your energy (kcal or kJ) and protein, carbs and fat against your daily targets.

**The Platewise idea:** AI can help you log food, but the nutrition numbers always come from a real food database, and every entry is labelled **Verified** or **Estimated** so you know how far to trust it.

> Platewise gives general nutrition information. It is not medical advice and is not a medical device.

---

## What works today

- **Onboarding:** energy unit (kcal or kJ, picked from your phone's region), weight and height units, your details, activity level and goal. It then suggests daily targets you can edit.
- **Today screen:** energy left today, protein / carbs / fat progress bars, and your foods grouped by meal.
- **Add food:** search a starter list of 16 common foods, or scan or type a barcode to look a product up on Open Food Facts.
- **Confirm step:** pick the amount and meal, see the numbers, then add it. Each entry shows Verified or Estimated.
- **Settings:** switch kcal / kJ, edit or recalculate targets, delete your account and data.
- **Sign-in and cloud saving (Stage 2):** sign in with your email and a 6-digit code, with no password. Your profile and diary are saved to your account and appear on any phone you sign in on. Signing in is optional: without an account, everything stays on the phone.
- **Works offline:** with no internet, changes are kept on the phone and uploaded the next time the app is open and online.

Sign-in only appears once you've connected the app to your own Supabase project (Part 3). Until then the app works on the phone only.

Coming next: the full food database, weight tracking screens, AI photo / voice / label logging, Apple Health and Health Connect, and Pro subscriptions. See [Roadmap](#roadmap).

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

## Part 3: Switch on sign-in and cloud saving (about 20 minutes)

This connects the app to your own free Supabase database, so people can sign in and their diaries are saved online. You do this once. You don't need to write any code: you copy and paste.

### Step 1: Create the Supabase project

1. Go to [supabase.com](https://supabase.com), sign up (signing up with GitHub is easiest), then click **New project**.
2. **Name:** `platewise`.
3. **Database password:** click **Generate a password** and save it in a password manager. You won't need it for the app, but keep it safe.
4. **Region:** choose the region closest to most of your users. **You can't change this later.** For a global launch, a US East or EU (Frankfurt or London) region is a common choice. If many of your users are in Europe, an EU region makes privacy law (GDPR) simpler.
5. Click **Create new project** and wait a minute or two while it sets up.

### Step 2: Create the tables

1. In the left menu, click **SQL Editor**, then click **New query** (or the **+** button).
2. In this repo, open [`supabase/migrations/20261221000000_initial_schema.sql`](supabase/migrations/20261221000000_initial_schema.sql). Select all of the text, copy it, paste it into the editor, and click **Run**. You should see **"Success. No rows returned"**.
3. Click **New query** again and do the same with [`supabase/migrations/20261222000000_sync.sql`](supabase/migrations/20261222000000_sync.sql).

Always run the files in date order, oldest first. Run each file only once (the second one is safe to run again, but the first one isn't).

### Step 3: Make the sign-in email send a code

By default Supabase emails a link. Platewise needs a 6-digit **code**, because a code works in Expo Go and on every phone.

1. In the left menu, click **Authentication**, then find **Emails** (it may be under **Configuration** or **Notifications**), and open the **Templates** tab.
2. Open the **Magic link** template (it may be called "Magic link or OTP"). Replace the **Body** with:

   ```html
   <h2>Your Platewise code</h2>
   <p>Enter this code in the app to sign in:</p>
   <p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
   <p>If you didn't ask for this, you can ignore this email.</p>
   ```

   Set the **Subject** to `Your Platewise sign-in code` and click **Save**.
3. Open the **Confirm signup** template and paste the **same body** in. New accounts get this email first, so it needs the code too. Click **Save**.

Keep the `{{ .Token }}` exactly as it is. Supabase swaps it for the real code.

### Step 4: Connect the app to your project

1. In Supabase, click **Project Settings** (the gear icon), then **API** (it may be called **API Keys** or **Data API**).
2. Copy the **Project URL** (it looks like `https://abcdefgh.supabase.co`).
3. Copy the **anon public** key (a long piece of text, or one starting `sb_publishable_` on newer projects).
4. In your `platewise` folder on your computer, find the file `.env.example`. Make a copy of it in the same folder and name the copy `.env.local`.
   - Files starting with a dot can be hidden. In VS Code, use **File → Open Folder**, choose `platewise`, and you'll see them in the sidebar. Right-click `.env.example`, choose **Copy**, then **Paste**, and rename the copy.
5. Open `.env.local` and replace the two example values with the ones you copied:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://abcdefgh.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=paste-the-anon-key-here
   ```

   Save the file.
6. **Restart the app:** in the terminal press `Ctrl + C`, then run `npx expo start --clear`, and scan the QR code again. The app only reads `.env.local` when it starts.

`.env.local` stays on your computer and is never uploaded to GitHub. **Never** put the `service_role` key (also called the "secret" key) or any AI key in it. Those keys can read everyone's data.

### Step 5: Try it

1. In the app, open **Settings** and tap **Sign in or create an account**. Or, on a fresh install, tap **I already have an account** on the first screen.
2. Type your email and tap **Email me a code**. Check your inbox (and your spam folder) for the 6-digit code, then type it in.
3. Settings should now say **Signed in as** your email, followed by **Everything is saved to your account.**
4. Check that it worked: in Supabase, open **Table Editor → diary_entries**, and your logged foods appear there.
5. To see syncing, install Expo Go on a second phone, sign in with the same email, and your diary appears.

### Before you launch: real email sending

Supabase's built-in email is for testing only. It sends just a few emails an hour, so it's fine for you, but not for real users. Before launch, connect an email service (for example Resend, Postmark or Amazon SES) under **Authentication → Emails → SMTP Settings**. We'll do this together in the launch stage.

### If sign-in doesn't work

| Problem | Fix |
| --- | --- |
| No "Sign in" button anywhere | The app didn't find `.env.local`. Check the file name (it has no `.txt` at the end), that it's in the `platewise` folder, then restart with `npx expo start --clear`. |
| The email has a link but no code | Step 3 wasn't saved, or only one of the two templates was changed. |
| "Too many codes requested" | Wait a minute. Supabase allows one code per minute per email. |
| "That code didn't work" | Codes expire after an hour, and only the newest code works. Tap **Send a new code**. |
| Settings says "Couldn't reach the server" | Your changes are safe on the phone. Check the internet connection and tap **Try again**. |

### What the database does

- Stores **energy in kJ** and converts for display, so switching units never changes your history.
- Saves a **snapshot** of the nutrition numbers on every diary entry, so fixing a food later never rewrites past days.
- Tags every entry **verified** or **estimated**. The database itself refuses an AI entry marked verified unless it's matched to a real food.
- **Row-level security:** each person can only ever read or change their own diary, weight and profile.
- **Account deletion** (`delete_my_account`) removes everything about that person, as Apple and Google require. The app's **Delete my account and data** button calls it.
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
| **1. Foundation** (done) | Onboarding, diary, search, barcode, units, database schema |
| **2. Accounts and sync** (done) | Email sign-in with a code, profile and diary saved to Supabase and synced across phones, offline-safe |
| 2b. More sign-in options | Sign in with Apple and Google (needs a development build), weight tracking screen, data export button |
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
