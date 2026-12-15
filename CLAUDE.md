# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project state

BodyHack is a personal fat-loss tracking app for a single user (Mrinmoy), planned as a **mobile-first React PWA** hosted on **Vercel**: all data lives on the device and works offline, synced to Dexie Cloud once signed in; the only server code is one Vercel function for sign-in. Backup files stay as a second safety net. The UI is meant to be modern and game-like, with a dashboard that makes predictions from the daily data. As of 14 Dec 2026 the project skeleton is set up: an app shell with 5 tabs, a working Today screen (daily quests, XP and levels, streak with shields, drift meter), a working Train screen (one-tap logging), a working Fuel screen, a working Journey screen (stage map, avatar, achievements, Sunday check-in with photos, file backup) and a working Stats screen (weight chart with forecast, weekly-adjustment coach, learned maintenance, strength, hard sets, adherence). Cloud sync (Dexie Cloud, username and password sign-in) replaced Google Drive sync on 15 Dec 2026; it needs the setup steps in README ("Cloud sync").

## Commands

- `npm run dev`: dev server
- `npm test`: Vitest, run once (`npm run test:watch` to watch). One file: `npx vitest run src/lib/trend.test.ts`; one test: add `-t "name"`.
- `npm run lint`: oxlint (config in `.oxlintrc.json`)
- `npm run typecheck`: `tsc -b`
- `npm run build`: type-check + production build, including the service worker (`dist/sw.js`)
- `npm run preview`: serve the build; use it to test PWA install and offline behaviour, which the dev server doesn't do
- `npx pwa-assets-generator --preset minimal-2023 public/favicon.svg`: regenerate the PNG icons after changing the logo

## Architecture

- Stack: Vite 8, React 19, TypeScript 7, Tailwind CSS v4 (CSS-first, no config file), React Router 7 (data router in `src/router.tsx`), Dexie 4 + `dexie-react-hooks`, `motion` for animation, `vite-plugin-pwa` (generateSW, auto-update). Fonts are self-hosted through `@fontsource-variable` so the app works offline at the gym.
- Design tokens (colours, fonts) live in the `@theme` block in `src/index.css` and become Tailwind classes (`bg-surface`, `text-lime`, `font-display`, …). Use the tokens instead of raw hex values.
- `src/db/db.ts`: the single Dexie database and its record types. Changing the schema means adding a new `this.version(n)`, never editing an existing one, because real data already lives on the phone. Keep records plain JSON-friendly data (photos are the only Blobs), since the backup file serialises every table. Synced tables need string or compound primary keys, never `++id`: records are keyed by what they are (`workouts` by date, `meals` by `[date+slot]`, `progressPhotos` by `[date+pose]`), so put replaces and two devices merge. Schema v3 copied the old auto-increment tables over and v4 dropped them (and the unused `gameEvents`). The sync addon adds `realmId` and `owner` to every record, so tests compare records with `toMatchObject`.
- `src/lib/`: pure domain logic (dates, schedule and ramp-up phases, US Navy body fat, rolling average), each with a `*.test.ts` beside it. Keep calculations here, out of components, so they stay testable.
- Dates are local calendar days stored as `'YYYY-MM-DD'` strings (`src/lib/dates.ts`). Components get the current time from `useNow()`, not `new Date()` during render, because the PWA stays open across midnight; oxlint's `react(purity)` rule also flags `new Date()` in render.
- `src/data/profile.ts`: seed values and diet targets from the docs.
- Training: `src/lib/training.ts` holds the pure rules: applying swaps and phases (`resolveSession`), pre-fills and double progression (`prefill`, never past `maxLoadKg`), and the pain swap chain and Finish session as `WorkoutLog → WorkoutLog` functions. `src/db/useWorkout.ts` reads today's log plus history and applies those functions in a transaction. Set logs are keyed by the exercise actually done; `swaps`, `painChecks` and `skipped` are keyed by the plan's exercise id (the slot).
- The rest timer (`src/lib/restTimer.ts`) is an end timestamp in localStorage behind `useSyncExternalStore`, so it survives tab switches and reloads. `RestTimerBar` is mounted in `AppShell`.
- `useToday()` honours `?date=YYYY-MM-DD` to test any plan day locally (e.g. `/train?date=2027-01-04`); the tab bar drops the parameter.
- Fuel: `src/lib/nutrition.ts` builds the day's plan (`dayPlan`: three slots, the meal-3 rotation, the Sunday rest-day variant, alcohol-night drops) and does the macro maths. Food values are per 100 g/ml, or per piece or teaspoon, in the state the plan weighs them (meat raw, rice cooked, oats/soya/dal dry). Logged `MealItem`s store a macro snapshot. `src/db/useDay.ts` holds the daily log, the day's meals and the week's daily logs.
- **Every write applies a change function to the stored record inside a Dexie transaction** (`update(fn)`, `updateDaily(fn)`, `updateMeal(slot, fn)`). Never write values computed from render-time props or event objects read later: rapid taps then drop increments, and React resets a controlled checkbox before an async write reads `e.target.checked`.
- Game layer: XP is **derived from the logs, never stored**, so editing a log can't leave XP out of sync. `src/lib/quests.ts` turns a day's daily log, meals and workout (`DayData`) into its quests and XP; `src/lib/progress.ts` computes levels, the streak (a day is kept when the session is done on a training day and at least 70% of quests are done; each 7 kept days earn a shield, max 2) and the drift meter. `src/db/usePlanDays.ts` loads every plan day for them. The `gameEvents` table stays in the schema but is unused.
- Journey: `src/lib/journey.ts` holds the 12 stages (one body-fat point each, 22% → 10%), cleared only by the Navy estimate from check-ins, never by the BIA scale or daily weight; bosses are achievements and never block a stage. `src/lib/achievements.ts` derives the 24 achievements from the logs like XP. The Sunday check-in quest is done by any check-in with waist and neck in that Monday–Sunday week.
- Stats: `src/lib/stats.ts` holds the dashboard maths. The forecast is a weighted regression over the last 14 days of weigh-ins (week 1 counts half: water) to 77 kg, the middle of the goal range. The coach applies the diet plan's adjustment rules to finished Monday–Sunday weeks from week 2 on and never suggests going below the 1,700 kcal floor; its advice does not change the Fuel targets. The coach, forecast, learned maintenance and drift meter discount diet-break weeks and the week after (water weight).
- Deloads (`phaseFor` in `src/lib/schedule.ts`): week 8 and every 8th week after are a deload plus diet break (`dietBreak: true`). An early deload, started from Train when a key lift falls two sessions in a row, is stored in the `deloads` table (schema v2) and runs from its start date to that Sunday, with no diet break. Deload: half sets rounded up, RPE 6 max, same weights at 2 fewer reps, no progression; pre-fills and strength trends skip deload sessions. `DayData.phase` carries each day's phase, early deloads included.
- Diet break (`dayPlan`): ~2,400 kcal target, 100 g more cooked rice in whichever main meal is picked (`SlotPlan.extraRiceG`) and a 4th meal slot, the 4 pm "Diet-break snack" (oats, milk, banana), with its own quest (`meal4`). Use `slotItems` for a slot's default items and `allMealsLogged` instead of counting 3 meals.
- Charts are hand-written SVG. Marks use the `chart-*` and `heat-*` tokens, not the neon accents: those are too bright for marks on the dark surface (checked with the dataviz palette validator).
- Backup (`src/db/backup.ts`): one JSON file with every table, photos as base64 data URLs, sync fields stripped; restore checks the file first (files from schema v1–v2 are converted to the new tables), then replaces everything in one transaction, which also syncs when signed in. When adding a table, add it to `TABLES` there.
- Cloud sync (`src/db/cloud.ts`, `useCloudSync.ts`, `api/dexie-token.ts`): `dexie-cloud-addon` is always loaded; `db.cloud.configure` runs only when `VITE_DEXIE_CLOUD_URL` is set (tests and local dev stay local-only). Options: `nameSuffix: false` (**required**: the default renames the IndexedDB database and strands the phone's existing data), `requireAuth: false` (the app never blocks on a login), `customLoginGui: true`, and our own `fetchTokens`, which posts the typed username and password with Dexie's public key to `/api/dexie-token`. That Vercel function checks them against `BODYHACK_USERNAME` and the scrypt `BODYHACK_PASSWORD_HASH` (`npm run hash-password`), then gets tokens from Dexie Cloud with the client secret for the fixed user id `bodyhack-owner`. There is no sign-up. The password is held only during sign-in; Dexie keeps a refresh token. Dexie raises dialogs on `db.cloud.userInteraction` and waits for an answer, so `answerCloudDialogs` dismisses or cancels them. Signing out wipes the phone's copy (it stays in the cloud).
- Tests replace jsdom's `Blob`/`File` with Node's (`src/test/setup.ts`), because fake-indexeddb can't structured-clone jsdom's and would store photos as empty objects.
- The steps target ramps 5,000 / 6,500 / 8,000 by plan week (`HABITS.stepsByWeek` in `src/data/profile.ts`). This is an interpretation, not something the docs state.
- Tests: jsdom + `fake-indexeddb` (`src/test/setup.ts`). Vitest globals are off, so import `describe`/`it`/`expect` from `vitest`.
- Deployment: Vercel static hosting plus the `api/` function; `vercel.json` rewrites every path except `/api/` to `index.html` for client-side routes. Server tests live in `src/server/` (files in `api/` become functions).

## Docs are the spec

- `docs/app-notes.md`: **the app brief**. Features, seed data, constraints, a draft data model (section 7) and open questions (section 8). Start here.
- `docs/training-plan.md`: the 6-day PPL plan. Source data for the exercise library, plan sessions, ramp-up, progression, deload and injury rules.
- `docs/diet-plan.md`: calorie/macro targets, the three meal slots, meal-3 weekly rotation, rest-day / pork-thali / alcohol exceptions, shopping list and adjustment rules.
- `docs/intake.md`: background (stats, history, injuries, lifestyle). **Where it conflicts with training-plan.md or diet-plan.md, the plans win** (for example, intake lists the *old* routine with overhead pressing and back squats, which the app must not use).

Decided 14 Dec 2026: the app's source of truth is typed data files transcribed from the docs (`src/data/exercises.ts`, `src/data/sessions.ts`, `src/data/foods.ts`, `src/data/meals.ts`). The docs stay the readable reference. When a plan doc changes, update the matching data file in the same change; `src/data/plan.test.ts` checks swap targets, the injury bans, the RDL cap and the plan's hard-set totals; `src/lib/nutrition.test.ts` checks that the meal templates reproduce the diet plan's meal and day totals. In-app editing may come later on top of this.

## Domain rules that span several docs

These are the easy-to-miss constraints that the app logic has to enforce:

- **Injury limits are hard rules, not suggestions.** No overhead pressing, dips, upright rows or behind-the-neck work (right shoulder). No barbell back squats or bent-over barbell rows (lower back). RDL capped at 80 kg and RPE 8. Exercises carry `shoulderSensitive` / `backSensitive` / `maxLoad` / `swapOptions` in the draft model for this reason.
- **Pain rule:** shoulder pain >3/10 during a set → suggest the plan's swap (bench → flat neutral DB press → seated machine press; Smith incline → incline machine press). Rehab sets (external rotations, scaption, face pulls) are mandatory.
- **Phases change targets:** ramp-up week 1 (14–20 Dec: max RPE 7, 10 min cardio; full sets, though day 1 ran at 2 sets: the user switched to full sets on 14 Dec 2026), week 2 (21–27 Dec: full sets, max RPE 8, 15 min), then the full plan. Deload every 6–8 weeks or after 2 sessions of falling strength (half sets, max RPE 6), lined up with a diet break (1 week at ~2,400 kcal every 8–10 weeks).
- **Double progression:** all sets at the top of the rep range at the listed RPE → add weight (+2.5 kg upper machines/cables and barbell, +5–10 kg leg machines), but never past `maxLoad`.
- **Diet targets:** 1,800 kcal (never below the 1,700 floor), ~142 g protein, ~58 g fat, ~180 g carbs. Sunday rest day is lower (~1,650–1,700, less rice). Saturday pork thali and alcohol nights (max 1×/week, drinks count toward calories) are *planned exceptions*, not failures.
- **Food weights** use different bases: meat raw, rice cooked, oats/soya/dal dry. The `food` model needs a unit basis per item.
- **Weekly adjustment** runs on the 7-day rolling average weight: loss <0.5 kg/week for 2 weeks → cut 100–150 kcal (rice first) or add 2k steps; loss >1.1 kg/week or fast strength loss → add 100–150 kcal.
- **Diet-break food, decided by the user (14 Dec 2026):** the plan only says "add rice and one extra meal"; the app adds 100 g cooked rice at the main meal plus a 4 pm snack of 50 g oats, 250 ml toned milk and a banana (~2,390 kcal on training days, ~2,125 on Sunday). Early deloads are offered from Train, not only the scheduled weeks.
- **Known gaps the user accepted (14 Dec 2026), not to be "fixed":** with the plan's portions, Sunday (egg curry + 40 g soya + curd snack) comes to ~1,550 kcal and ~104 g protein, and the pork-thali Saturday to ~1,790 kcal (the plan guessed 1,900–2,000). The app shows the real numbers; don't change the templates to hit targets.
- **Body fat** is the US Navy formula (male: height, waist, neck). BIA scale readings are secondary only (±3–5%).
- **Schedule:** week starts Monday 14 Dec 2026; Mon Push A, Tue Pull A, Wed Legs A, Thu Push B, Fri Pull B, Sat Legs B, Sun rest. He trains after 7 pm and eats at ~1 pm, ~6:15 pm and ~9 pm, so the gym/evening flow is the primary use case (offline support matters).

## UI decisions (13 Dec 2026)

- Full game layer: XP and levels, daily quests, streaks with shields, a drift meter, achievements, and a 12-stage Journey map from 22% to 10% body fat with an avatar that gets leaner. Every reward maps to a plan target, never to app usage.
- Backup: a manual JSON export/import plus cloud sync. Google Drive sync (built 14 Dec 2026) was replaced on 15 Dec 2026 by Dexie Cloud with a username and password only the user knows, because the Google Cloud setup was too much work.
- Images: illustrated style (custom SVG for exercises, muscle maps and avatars), not photos.
- Exercise videos (decided 14 Dec 2026): no stored video links. Each exercise in Train has a play button (`VideoSearchLink`) that opens a YouTube search for the name of the exercise actually done (swaps included). It opens in a new tab or the YouTube app, so it needs internet.
- Theme: dark with neon accents for now; the final theme is still to be decided.
- Workout logging is "confirm, don't type": sets are pre-filled (last session's numbers, or the new weight when progression is due) and one tap logs one. Only key lifts are logged per set; accessories get one tick per exercise. "Finish session" can log everything left as planned. A completed session earns full XP and keeps the streak however much detail was logged, so a lazy log never costs him the streak.
- 5-tab layout: Today, Train, Fuel, Stats, Journey. Clickable mockup: https://claude.ai/artifact/6oCGhXLqK6YrHJdvQK7RSZ

## Design intent

The app exists to stop "drift" (his past regain came from skipped sessions, skipped exercises and large rice portions). Features that surface drift early (streaks, missed sessions, weight/waist trends, adherence) are central, not extras. It should be quick to log at the gym on a phone.
