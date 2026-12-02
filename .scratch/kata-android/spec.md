Status: ready-for-agent

# Kata Android

## Problem Statement

The web app on GitHub Pages is good for everyone, and it stays. I also want Kata as an Android app on my phone, with my watch data in it, so I have one health app that is mine and keeps its data on my phone. Huawei Health and Samsung Health do the job but keep data in their cloud.

## Solution

One codebase, two builds:

- **Kata Light**: the web app, as today, published on GitHub Pages.
- **Kata Android**: the same app in an Android shell (Capacitor), plus features the web cannot have. It first imports workouts from Health Connect, where Gadgetbridge writes the watch data.

Any common change is made once and reaches both builds.

## Decision log

**Two builds, one codebase**
- The React code in `app/` is shared. The Android project lives in `app/android/`. Nothing is rewritten in Kotlin except the bridge to Health Connect.
- Every change has a scope: `common` (default), `android` or `web`. See "Scope" in `docs/ROADMAP.md`.
- Screens do not ask which build they run in. Device differences go behind `app/src/platform/`; Android-only features live in `app/src/health/` and are left out of the web bundle at build time.
- Both builds have the same database schema and the same backup format. `validateBackup` rejects unknown tables, so a table added for Android must also exist in Light.
- Both share the design system. An Android-only screen uses the same components and tokens, and its design is approved before it is built.

**Health data**
- Kata reads Health Connect, not Gadgetbridge or a watch. It works with any app that writes there.
- Read only. Kata never writes to Health Connect.
- The user chooses which source app to read, so two apps recording the same run do not create duplicates.
- Import runs when the app opens or returns to the foreground, and from a "Sync now" button. Background import is later.
- Workouts first. Daily heart rate and steps, sleep and a dashboard follow as separate specs.

**Local only**
- No account, server, analytics or cloud. Android automatic backup is off. The release removes the INTERNET permission if the shell works without it (ticket 01 finds out).
- Manual backup is the only copy, so the export and the 14-day nudge must work on Android.

**Distribution**
- Private first, public once it has been used for a while.
- All source stays in this repo, which is public. A separate private repo holds only the release workflow, the signing key (as secrets) and the APKs.
- `applicationId` is `io.github.djickdjock.kata`. It and the signing key never change: changing either means a fresh install without the data.
- `versionCode` is the commit count on `main`, so it always rises.

## Checked so far

Checked by hand with a Huawei Watch Fit Special Edition:
- Gadgetbridge writes workouts to Health Connect; a run is there.
- The run has no GPS track. The watch had reported outdated satellite data before it. Gadgetbridge cannot send Huawei satellite data (Codeberg issue 3928). Whether the track is missing in Gadgetbridge too is not confirmed.
- Not itemised: which fields the run has (distance, heart rate, calories), sleep and steps.

So a route is optional everywhere, and distance may be an estimate.

## Import rules

- **Type:** running and treadmill become Run; walking and hiking Walk; biking and stationary biking Bike; pool and open water Swim; anything else Other, with the workout's name in the notes.
- **Fields:** start, duration, distance, average and maximum heart rate, a heart-rate series of at most one point per 10 seconds, calories. A missing value stays missing, never zero.
- **Identity:** `source` is `health-connect` and `externalId` is the Health Connect record id. A record with a known id is skipped. A record from the same source app with the same type starting within 60 seconds of an imported one is the same workout rewritten: skip it and store the new id.
- **Already logged by hand:** when a manual activity of the same type overlaps at least half of the workout, fill only its empty distance, calories and heart rate and store the id. Its other values stay.
- **Recorded during a Kata session:** when a Kata session overlaps at least half of the workout, do not create an activity (it would count twice). A session with no step done is not an active day and does not hide the workout. The daily heart rate spec decides how to attach that data.
- **User changes win:** import never changes an activity again after creating it. A deleted imported activity does not come back. A workout deleted in Health Connect stays in Kata.
- **Period read:** the last 30 days every time (the Health Connect limit without the extra history permission), further back after a longer pause. A watch can sync late, and reading again changes nothing. After choosing another source app, only workouts that start after the choice, so runs already imported from the first app do not come twice.
- The last sync date is device-local, like the last backup date. Every handled workout (id, app, type, start, outcome) is kept in one settings row, so it travels in backups; that is what stops a deleted or rewritten workout from coming back.

## Detail data

What Gadgetbridge shows for a walk or run, kept with the imported activity. Research: `research-workout-details.md`. Ticket 11 builds the data; the screen is ticket 10, after the design (09).

- **Read:** speed, steps, step cadence and elevation gained, from the chosen source app during the workout, like the other measures. The route is read from the workout itself, by its id.
- **Routes need one more permission.** Health Connect does not give "exercise routes" with the other reads: only in its settings (App permissions, Kata, Exercise routes, Always allow) or in a dialog for one workout. Without it, a workout with a route is marked "route blocked", and Watch data says how to allow it. Once allowed, the next sync reads the routes still in Health Connect. Kata reads routes only in the foreground.
- **Computed, then stored** in `details` on the activity (no new table, no schema version):
  - per-km splits (time, pace, average heart rate), the last one partial, adding up to the distance the activity shows and to its duration;
  - a smoothed pace series of at most 200 points, stopped (slower than 20 min/km) left blank;
  - a cadence series of at most 200 points;
  - elevation gain (the app's, else climbs in the route altitudes) and steps;
  - the route simplified for drawing: at most 500 points, start and end kept, about 1 m precision.
  Rules: header of `app/src/health/details.ts`. A 60-minute run with everything stays under 40 KB.
- **Missing stays missing.** No route without a GPS fix, no splits from one average speed. An empty `details` means "read, nothing found", so it is not read again.
- **Earlier imports get details** on a sync, while Health Connect still has the workout (the last 30 days) and it has settled: same record id and start. Only `details` is written, so the user's changes stay. Manual activities, even merged with a workout, and a reused id at another time are left alone.
- **Both builds** keep `details` in backups. Kata Light stores and restores it unchanged, and will show it once the details screen exists. Editing an activity keeps it.
- Laps and the watch's own per-km table are not in Health Connect; Kata's splits are computed and can differ from Gadgetbridge's by a few seconds.

## Testing Decisions

- The import rules are a pure module: records and existing data in, rows to write out. Tested like the history engine, with no Android code.
- A backup from each build imports into the other (data boundary tests).
- The web build is checked to contain no health code.
- Health Connect, sound, vibration, wake lock, back button and file export are checked on the phone.

## Build order

1. Shell on the phone (01), then device behaviour (02) and checks for both builds (03)
2. Signed builds (04), then move the data over (05)
3. Health Connect bridge (06) and import rules (07), then sync settings (08)
4. Workout detail data (11), workout details: design (09), then build (10)

## Out of Scope

- Live heart rate in the player: Gadgetbridge does not offer real-time data for Huawei.
- Background import, GPS map, phone GPS recording, sleep, steps, dashboard (see the roadmap).
- iOS and the Play Store.
