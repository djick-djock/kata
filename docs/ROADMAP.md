# Kata roadmap

Source for the roadmap section of the progress artifact, for both builds of Kata. One line per item: `- **Title** — detail`. Sections: Done, Next, Later.

## Scope

Kata has one codebase and two builds: Kata Light (web, GitHub Pages) and Kata Android. Each Next and Later item starts its title with its scope:

- `[Common]`: made once, reaches both builds. The default when a request does not say.
- `[Android]`: needs the phone or Health Connect. Kata Light must keep working without it.
- `[Web]`: only concerns the web app or its hosting.

A request that names one app but touches shared behaviour is still `[Common]`, unless the owner says to limit it. Tickets carry the same value on a `Scope:` line.

## Done

- **Device spike** — proved on a Galaxy S22 with Spotify: beeps play over music, screen stays awake, so the PWA route is confirmed.
- **Exercises, routines and player** — 52-exercise library with variants, routine builder with warm-up blocks and custom steps, player with both modes, cues, completion screen, Home and Settings.
- **History and streak** — monthly stats, calendar, recent list, session details and delete, Home week strip and streak.
- **Log activity** — runs, walks, bike and swim logged by hand, counted in streak, calendar and stats.
- **Feedback round 1** — exercise info from the picker and from routine steps, written details for custom exercises, and Owner mode reworked to list custom exercises in use (plus reading a backup file) instead of importing drawings.
- **Backup and Owner mode** — export and restore of all data with a 14-day nudge, hidden Owner mode, Request drawing prompt and local drawing import.
- **Hosting for family and friends** — the web app stays public on GitHub Pages as Kata Light.
- **[Common] Routine view** — tapping a routine shows it read-only, with Edit, Play and Step by step. Spec in `.scratch/kata-routine-view/`.
- **[Common] Starter routines** — a ready-made set shipped with both builds, offered when there is no routine, updatable without losing your changes.
- **[Android] Kata Android shell** — the same app installed on the phone, with sound, vibration, screen-awake and backup checked again. Spec in `.scratch/kata-android/`.
- **[Android] Import watch workouts** — from Health Connect, where Gadgetbridge writes them. Replaces file import and Strava sync.
- **[Android] Workout detail data** — route, per-km splits, pace, cadence, elevation and steps read from Health Connect and kept with the workout.
- **[Common] Workout details** — every activity opens on a details screen: summary, splits, heart rate and route in tabs; imported workouts marked Watch in History.
- **[Android] Private signed builds** — built daily by the private repo `kata-android-builds`; a newer build installs over an older one and keeps the data (0.1.58 over 0.1.55).
- **[Common] Latest on Home** — one tile per type (activities and routine categories) with the newest entry, how long ago and its key numbers, opening its details.
- **[Common] Used in routines** — an exercise shows how many routines use it and opens the list of them.
- **[Common] Move data between the two apps** — backup from Kata test or Kata Light restored into Kata; counts checked on the phone. Guide in `app/README.md`.

## Next

- **[Common] Keep reporting bugs and UX tweaks** — each one becomes a small ticket and is fixed in the app.
- **[Common] Feedback round 2** — player in landscape, bigger exercise image, automatic rest between exercises per block, Home with pinned routines above a compact Latest, a run and its stretch grouped as one workout. Tickets in `.scratch/kata-feedback-2/`, layouts prototyped first.
- **[Common] Use it for a week or two** — real routines on a real phone, then list what annoys you. Cheapest way to find what matters.
- **[Common] Review content and looks** — dark theme colours (derived, not designed), the how-to text for the 23 new exercises, and the five rough drawings.
- **[Web] Device checks still pending** — touch drag in the builder, the real share sheet, installed-app storage grant, timing after leaving the app.

## Later

- **[Android] Record runs with the phone's GPS** — the phone is often carried for music, so Kata can record the route itself and attach it to the watch workout. Needs the location permission and a notification while recording.
- **[Android] Route map** — the route is drawn on the details screen without a map; a real map background later, still without the internet or a map service.
- **[Android] Daily heart rate and steps** — including the average heart rate of a Kata session.
- **[Android] Sleep** — as much detail as the watch gives.
- **[Android] Health dashboard** — last, once the reliable data is known.
- **[Android] Background import** — without opening the app.
- **[Android] Public APK** — once it has been used for a while and works with other sources.
- **[Common] Raspberry Pi request service** — separate project: takes app-tagged requests (like drawing requests) and answers them with Claude. Kata already has the request seam; only a new transport is needed.
- **[Common] French interface** — all exercise text already has language slots; the screens still need translating.
- **[Common] Week and year history views** — the data is already stored in full detail.
- **[Common] Weekly schedule and reminders** — not planned yet; left out of v1 on purpose.
