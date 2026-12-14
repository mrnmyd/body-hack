# BodyHack

A personal, game-like fitness tracker for one goal: getting from ~21% to 10% body fat. It shows daily quests, workout logging with one-tap sets, a meal tracker built on the diet plan, and a dashboard that projects when the goal will be reached.

It's an installable PWA with no backend. All data stays on the phone (IndexedDB), with file export and Google Drive sync for backup.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # unit and component tests
npm run build      # production build in dist/
npm run preview    # serve the build (to test install and offline mode)
```

Requires Node 22 or newer.

## Deploy

Import the GitHub repository in Vercel. It detects Vite automatically: build command `npm run build`, output directory `dist`. `vercel.json` sends every route to the app.

## Docs

The plans the app is built from are in [`docs/`](docs/): the [app brief](docs/app-notes.md), the [training plan](docs/training-plan.md), the [diet plan](docs/diet-plan.md) and the [intake notes](docs/intake.md).
