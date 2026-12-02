# Kata app

The real Kata app (Vite, React, TypeScript, Dexie, vite-plugin-pwa). The `spike/` folder is separate and nothing is imported across folders.

## Commands (run in `app/`)

- `npm install`
- `npm run dev` - dev server (served under `/kata/`)
- `npm test` - Vitest (jsdom for UI tests, in-memory IndexedDB via fake-indexeddb for data tests)
- `npm run build` - typecheck, then static output in `dist/`
- `npm run preview` - serve the build at `http://localhost:4173/kata/`

## Android

`android/` is the Capacitor shell for Kata Android (spec in `.scratch/kata-android/`). It needs JDK 21 and the Android SDK (`JAVA_HOME`, `ANDROID_HOME`).

- `npm run build:android` builds the web code into `dist-android/` and copies it into the shell
- `cd android && ./gradlew assembleDebug` makes `app/build/outputs/apk/debug/app-debug.apk`, installed as "Kata test" next to the real app

`__ANDROID__` is true only in this build. Use it in `src/platform` and `src/health`, never in screens.

## Move your data to Kata Android

Your routines, history and settings travel in one backup file. Do this once, on the phone that has the installed web app.

1. In Kata Light (the web app), tap the gear (Settings) on Home or History, then in the Backup group tap **Export backup**. On Android Chrome the share sheet opens when it can: pick Drive, Files or "Save to device". If it does not open, the file `kata-backup-YYYY-MM-DD.json` is saved to the Downloads folder.
2. Install Kata Android.
3. In Kata Android, open Settings and tap **Import backup**. Pick the `.json` file. Read the confirmation, then tap **Replace everything**.
4. Check the numbers against the web app: the number of routines (Routines tab), the month shown on History with its totals, and the Active streak at the top of History.
5. If you want, remove the web app from the home screen (long-press the icon, then remove or uninstall). Keep the backup file until you are sure everything is there.

Two things to know:

- **Importing replaces everything** in the app you import into: routines, sessions, activities and settings. Nothing is merged. Do it in an empty Kata Android, or export a backup there first.
- **The two apps do not sync with each other** after the move. They keep separate data on the phone. Anything you do in Kata Light after exporting stays there; to carry it over, export and import again.

The backup format and database are the same in both builds, so the file also imports the other way (Kata Android to Kata Light).

## Layout

`src/ui` shared components and CSS (tokens, theme), `src/screens` tab and pushed screens, `src/data` Dexie database, `src/engine` session engine (empty, later tickets), `src/audio` tone synthesis and cue player, `src/platform` wake lock, vibration, persistent storage, service worker registration.

## Exercise catalog and drawings

`src/catalog` is read-only app data (57 exercises, `exercises.ts`) with a lookup module (`index.ts`: `allExercises`, `findExercise`, `variantsOf`, `warmUpExercises`, `localized` with English fallback). Nothing from it is stored in Dexie; only the personal video link is (table `exerciseLinks`).

**Drawing convention.** Drop an SVG into `src/catalog/drawings/` named after the exercise id: `<exercise-id>.svg`. A variant with its own drawing uses `<exercise-id>--<variant-id>.svg`. That is all: files are bundled by a Vite glob (offline, no code change) and exercises without a file show the placeholder. SVG rules for theming: draw the figure with `currentColor` (the app sets it to the category tint), use `var(--ill-far, ...)` for far limbs, `var(--color-line)` for the floor, `var(--ill-bg, transparent)` for head fills, and no hard-coded background rectangle. See `drawings/squat.svg` (single-line style from `docs/assets`) and `drawings/push-up--knee.svg` (converted two-panel archive drawing).

## Base path

Served from a sub-path. Default `/kata/`; override with `VITE_BASE`, e.g. `VITE_BASE=/ npm run build`. The router and the service worker follow it.

## Theme

`src/ui/tokens.css` is a copy of `docs/design/tokens.css` (light). `src/ui/theme.css` adds the dark theme, which follows the device. The design docs only define light values, so the dark values are derived and need design sign-off. Phase colours are never overridden.

## Deploy

`.github/workflows/app-pages.yml` builds app and spike into one Pages artifact (app at `/<repo>/`, spike at `/<repo>/spike/`) and deploys with `actions/deploy-pages` (on push to `main` touching `app/` or `spike/`, or manually). It is not enabled until Pages is set to "GitHub Actions". The older `spike-pages.yml` also deploys to Pages (spike only, at the root), so a spike deploy would replace the app: disable or delete it once the app workflow is in use.

## Testing on the phone

Install and offline behaviour need HTTPS, so use the deployed URL. After the first load, turn on airplane mode and reopen the installed app.
