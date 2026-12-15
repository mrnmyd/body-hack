# BodyHack

A personal, game-like fitness tracker for one goal: getting from ~21% to 10% body fat. It shows daily quests, workout logging with one-tap sets, a meal tracker built on the diet plan, and a dashboard that projects when the goal will be reached.

It's an installable PWA. All data lives on the phone (IndexedDB) and works offline; once signed in, it syncs to Dexie Cloud. Backup files are the second safety net.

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

Import the GitHub repository in Vercel. It detects Vite automatically: build command `npm run build`, output directory `dist`. `vercel.json` sends every route to the app except `/api/`, where `api/dexie-token.ts` runs as a Vercel function (the sign-in check).

## Cloud sync

Sync is optional and needs a one-time setup. Without it, the app is local-only and the Backup screen still saves and restores backup files.

Sign-in is a username and password known only to you. There is no sign-up: `api/dexie-token.ts` checks the password against a hash, and only then asks Dexie Cloud for a sync token for the one owner account. The Dexie Cloud client secret lives only in Vercel's environment variables, never in the app.

1. **Create the database** (in the project folder; it emails you a one-time code):

   ```sh
   npx dexie-cloud create
   ```

   This writes `dexie-cloud.json` (the database URL) and `dexie-cloud.key` (the client ID and secret). Both are gitignored; never commit or share the key.

2. **Allow the app's origins:**

   ```sh
   npx dexie-cloud whitelist https://body-hack.vercel.app
   npx dexie-cloud whitelist http://localhost:5173
   npx dexie-cloud whitelist http://localhost:4173
   ```

3. **Pick a password** (12+ characters; a few random words work well) and hash it. The password is typed hidden and only the hash is printed:

   ```sh
   npm run hash-password
   ```

4. **In Vercel → Settings → Environment Variables** (Production), add:

   | Name | Value |
   |---|---|
   | `VITE_DEXIE_CLOUD_URL` | the database URL in `dexie-cloud.json` |
   | `DEXIE_CLOUD_CLIENT_ID` | the client ID in `dexie-cloud.key` |
   | `DEXIE_CLOUD_CLIENT_SECRET` | the client secret in `dexie-cloud.key` |
   | `BODYHACK_USERNAME` | your username |
   | `BODYHACK_PASSWORD_HASH` | the line `npm run hash-password` printed |

   Then **redeploy**: the database URL is built into the app.

5. **On the phone:** Journey → Sync and backup → sign in. Data already on the phone uploads the first time. The session lasts for months; sign in again only if the app asks.

To change the password later, run `npm run hash-password` again, replace `BODYHACK_PASSWORD_HASH` and redeploy. The data stays: it belongs to a fixed owner id, not to the username.

For local development, `.env.local` can hold `VITE_DEXIE_CLOUD_URL`, but `npm run dev` doesn't run `/api`, so sign-in only works on the deployed site. Without the variable, the dev app is local-only.

## Docs

The plans the app is built from are in [`docs/`](docs/): the [app brief](docs/app-notes.md), the [training plan](docs/training-plan.md), the [diet plan](docs/diet-plan.md) and the [intake notes](docs/intake.md).
