# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project state

BodyHack is a personal fat-loss tracking app for a single user (Mrinmoy), planned as a **mobile-first React PWA** hosted on **Vercel with no backend**: all data stays on the device, so backup/export is a core feature, not an extra. The UI is meant to be modern and game-like, with a dashboard that makes predictions from the daily data. As of 14 Dec 2026 the project skeleton is set up: an app shell with 5 tabs, a working Today screen (weigh-in saved to IndexedDB) and placeholder screens for the rest.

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
- `src/db/db.ts`: the single Dexie database and its record types. Changing the schema means adding a new `this.version(n)`, never editing an existing one, because real data already lives on the phone. Keep records plain JSON-friendly data (photos are the only Blobs), since backup export and Drive sync serialise every table.
- `src/lib/`: pure domain logic (dates, schedule and ramp-up phases, US Navy body fat, rolling average), each with a `*.test.ts` beside it. Keep calculations here, out of components, so they stay testable.
- Dates are local calendar days stored as `'YYYY-MM-DD'` strings (`src/lib/dates.ts`). Components get the current time from `useNow()`, not `new Date()` during render, because the PWA stays open across midnight; oxlint's `react(purity)` rule also flags `new Date()` in render.
- `src/data/profile.ts`: seed values and diet targets from the docs.
- Tests: jsdom + `fake-indexeddb` (`src/test/setup.ts`). Vitest globals are off, so import `describe`/`it`/`expect` from `vitest`.
- Deployment: Vercel static hosting; `vercel.json` rewrites every path to `index.html` for client-side routes.

## Docs are the spec

- `docs/app-notes.md`: **the app brief**. Features, seed data, constraints, a draft data model (section 7) and open questions (section 8). Start here.
- `docs/training-plan.md`: the 6-day PPL plan. Source data for the exercise library, plan sessions, ramp-up, progression, deload and injury rules.
- `docs/diet-plan.md`: calorie/macro targets, the three meal slots, meal-3 weekly rotation, rest-day / pork-thali / alcohol exceptions, shopping list and adjustment rules.
- `docs/intake.md`: background (stats, history, injuries, lifestyle). **Where it conflicts with training-plan.md or diet-plan.md, the plans win** (for example, intake lists the *old* routine with overhead pressing and back squats, which the app must not use).

Whether the markdown plans stay the source of truth (parsed or converted to JSON) or the app takes over is still open (app-notes §8). Don't hard-code plan data in a way that makes that decision for the user without asking.

## Domain rules that span several docs

These are the easy-to-miss constraints that the app logic has to enforce:

- **Injury limits are hard rules, not suggestions.** No overhead pressing, dips, upright rows or behind-the-neck work (right shoulder). No barbell back squats or bent-over barbell rows (lower back). RDL capped at 80 kg and RPE 8. Exercises carry `shoulderSensitive` / `backSensitive` / `maxLoad` / `swapOptions` in the draft model for this reason.
- **Pain rule:** shoulder pain >3/10 during a set → suggest the plan's swap (bench → flat neutral DB press → seated machine press; Smith incline → incline machine press). Rehab sets (external rotations, scaption, face pulls) are mandatory.
- **Phases change targets:** ramp-up week 1 (14–20 Dec: 2 sets, max RPE 7, 10 min cardio), week 2 (21–27 Dec: full sets, max RPE 8, 15 min), then the full plan. Deload every 6–8 weeks or after 2 sessions of falling strength (half sets, max RPE 6), lined up with a diet break (1 week at ~2,400 kcal every 8–10 weeks).
- **Double progression:** all sets at the top of the rep range at the listed RPE → add weight (+2.5 kg upper machines/cables and barbell, +5–10 kg leg machines), but never past `maxLoad`.
- **Diet targets:** 1,800 kcal (never below the 1,700 floor), ~142 g protein, ~58 g fat, ~180 g carbs. Sunday rest day is lower (~1,650–1,700, less rice). Saturday pork thali and alcohol nights (max 1×/week, drinks count toward calories) are *planned exceptions*, not failures.
- **Food weights** use different bases: meat raw, rice cooked, oats/soya/dal dry. The `food` model needs a unit basis per item.
- **Weekly adjustment** runs on the 7-day rolling average weight: loss <0.5 kg/week for 2 weeks → cut 100–150 kcal (rice first) or add 2k steps; loss >1.1 kg/week or fast strength loss → add 100–150 kcal.
- **Body fat** is the US Navy formula (male: height, waist, neck). BIA scale readings are secondary only (±3–5%).
- **Schedule:** week starts Monday 14 Dec 2026; Mon Push A, Tue Pull A, Wed Legs A, Thu Push B, Fri Pull B, Sat Legs B, Sun rest. He trains after 7 pm and eats at ~1 pm, ~6:15 pm and ~9 pm, so the gym/evening flow is the primary use case (offline support matters).

## UI decisions (13 Dec 2026)

- Full game layer: XP and levels, daily quests, streaks with shields, a drift meter, achievements, and a 12-stage Journey map from 22% to 10% body fat with an avatar that gets leaner. Every reward maps to a plan target, never to app usage.
- Backup: both a manual JSON export/import and optional Google Drive sync (client-side OAuth, no server).
- Images: illustrated style (custom SVG for exercises, muscle maps and avatars), not photos.
- Theme: dark with neon accents for now; the final theme is still to be decided.
- Workout logging is "confirm, don't type": sets are pre-filled (last session's numbers, or the new weight when progression is due) and one tap logs one. Only key lifts are logged per set; accessories get one tick per exercise. "Finish session" can log everything left as planned. A completed session earns full XP and keeps the streak however much detail was logged, so a lazy log never costs him the streak.
- 5-tab layout: Today, Train, Fuel, Stats, Journey. Clickable mockup: https://claude.ai/artifact/6oCGhXLqK6YrHJdvQK7RSZ

## Design intent

The app exists to stop "drift" (his past regain came from skipped sessions, skipped exercises and large rice portions). Features that surface drift early (streaks, missed sessions, weight/waist trends, adherence) are central, not extras. It should be quick to log at the gym on a phone.
