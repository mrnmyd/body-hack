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

## Google Drive sync

Drive sync is optional and needs a one-time Google Cloud setup. Without it, the Backup screen still saves and restores backup files.

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project (for example "BodyHack").
2. **APIs & Services → Library:** enable the **Google Drive API**.
3. **Google Auth Platform** (the OAuth consent screen):
   - App name: BodyHack. Audience: **External**, publishing status **Testing**.
   - Add your own Google account as a **test user**.
   - Data access: add the scope `https://www.googleapis.com/auth/drive.file`. It is non-sensitive: the app can only see files it creates.
4. **Clients → Create client:** type **Web application**. Under **Authorized JavaScript origins**, add:
   - `http://localhost:5173` (dev server) and `http://localhost:4173` (`npm run preview`)
   - your Vercel URL once deployed, for example `https://bodyhack.vercel.app`

   No redirect URIs are needed.
5. Copy the client ID into `.env.local` (start from `.env.example`), then restart `npm run dev`:

   ```sh
   VITE_GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
   ```

6. On Vercel, add the same variable under Project Settings → Environment Variables and redeploy.

While the app is in Testing, Google shows an "unverified app" screen on first sign-in; continue past it. Google only allows `https` or `localhost` origins, so on the phone Drive sync works from the deployed Vercel site, not from the dev server's LAN address.

Sync keeps a `BodyHack` folder in your Drive: one data file plus one file per progress photo. Drive keeps earlier versions of the data file. Sign-in lasts about an hour; after a restart the next sync needs a tap.

## Docs

The plans the app is built from are in [`docs/`](docs/): the [app brief](docs/app-notes.md), the [training plan](docs/training-plan.md), the [diet plan](docs/diet-plan.md) and the [intake notes](docs/intake.md).
