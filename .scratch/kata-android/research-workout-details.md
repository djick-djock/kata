# Research: walk and run details from Gadgetbridge in Kata Android

Scope: `android`. Research only; no code was changed.

Question: can Kata Android show what Gadgetbridge shows for a walk or run (GPS track, per-km splits, pace over time, heart rate over time) without opening Gadgetbridge, for a Huawei Watch Fit Special Edition on a Samsung Galaxy S22, with no INTERNET permission?

Sources were read on 2026-12-01. Gadgetbridge source is from a shallow clone of `master` at commit `e550703708` (2026-11-29), from https://codeberg.org/Freeyourgadget/Gadgetbridge. Paths below are relative to `app/src/main/java/nodomain/freeyourgadget/gadgetbridge/` unless they start with `app/`.

## Short answer

- Gadgetbridge already writes the GPS route, per-sample heart rate, per-sample speed and per-sample step cadence to Health Connect for Huawei workouts. This depends on two things: the "Detailed workout sync" setting is on (it is on by default), and Gadgetbridge has been given the Health Connect "exercise route" write permission.
- It does not write laps or per-km splits. Kata can compute splits and a pace curve from the route timestamps, or from the speed samples when there is no route.
- Kata needs four more read permissions (speed, step cadence, elevation, routes) and, for the route, either a one-time "Always allow" for exercise routes in Health Connect or a consent dialog for each session. connect-client 1.1.0, which Kata already uses, has everything needed.
- A route only exists when the watch got a GPS fix. The run checked earlier had no track, and the cause (outdated satellite data on Huawei, issue 3928) is still open in Gadgetbridge.

## 1. What Gadgetbridge writes to Health Connect

### Where the code is

- `util/healthconnect/syncers/RecordedWorkoutSyncer.kt` writes the workouts.
- `util/healthconnect/syncers/WorkoutSyncerUtils.kt` maps exercise types, builds segments and sets the record ids.
- `util/healthconnect/HealthConnectPermissionManager.kt` lists the permissions Gadgetbridge requests.
- `service/devices/huawei/HuaweiActivityTrackProvider.java` is the Huawei source of the per-point data.

### Two paths

`RecordedWorkoutSyncer.sync()` chooses one of two paths for each workout:

```kotlin
val useDetailedSync = prefs.getBoolean(GBPrefs.HEALTH_CONNECT_DETAILED_WORKOUT_SYNC, true)
...
if (useDetailedSync && loadedTrack != null && activityPoints != null && activityPoints.isNotEmpty()) {
    processDetailedWorkout(...)
} else {
    processAggregateWorkout(...)
}
addWorkoutDistanceRecord(...)
```

The setting `health_connect_detailed_workout_sync` is on by default (`app/src/main/res/xml/health_connect_preferences.xml`). Its label says: *"Detailed workout sync: Sync GPS routes and per-second metrics (heart rate, speed, power) for workouts."*

### Records written for one workout

| Record | Detailed path (track points exist) | Aggregate path | Notes |
|---|---|---|---|
| `ExerciseSessionRecord` | yes, with `exerciseRoute` when the route permission is granted and there are at least 2 located points | yes, no route | `title` = workout name or activity label |
| `exerciseRoute` | `buildSanitisedRoute()`: lat, lon, time, altitude, hdop and vdop as accuracies | no | Drops points outside the session window, invalid coordinates and duplicate timestamps |
| `segments` | only for strength types with FIT sets (`usesSetSegments`) | same | Nothing for runs or walks |
| `laps` | **never** (no `ExerciseLap` anywhere in the syncer) | never | |
| `HeartRateRecord` | one record, one sample per track point with HR > 0 | none from the workout syncer | All-day HR is written separately by `HeartRateSync.kt` |
| `SpeedRecord` | one record, one sample per point with speed > 0 | one sample at mid-workout with the average speed | |
| `StepsCadenceRecord` | per point (`addDetailedCadenceRecords`), otherwise the summary average | summary average | Walking and running |
| `PowerRecord` | per point when present | no | Not relevant for this watch |
| `DistanceRecord` | one record over the whole workout from the summary distance (`addWorkoutDistanceRecord`) | same | Overlapping per-minute distance is deleted |
| `ElevationGainedRecord` | from the summary, or from point altitudes if the summary has none | from the summary | |
| `ActiveCaloriesBurnedRecord` / `TotalCaloriesBurnedRecord` | from the summary, when the device has no granular active calories | same | Total only when active and resting are known |
| `StepsRecord` | not per workout | not per workout | `StepsSyncer.kt` writes per-minute steps from activity samples |

The route code (`RecordedWorkoutSyncer.kt`, `processDetailedWorkout`):

```kotlin
val exerciseRoute = if (PERMISSION_WRITE_EXERCISE_ROUTE in grantedPermissions) {
    buildSanitisedRoute(activityPoints, workoutStartInstant, workoutEndInstant, deviceName)
} else { null }
...
ExerciseSessionRecord(..., segments = exerciseSegments, exerciseRoute = exerciseRoute, ...)
```

Every workout record gets a stable `clientRecordId` (`WorkoutSyncerUtils.workoutClientRecordId`):

```kotlin
"gb-workout-$recordTypeKey-$summaryId"   // e.g. gb-workout-session-42, gb-workout-heart-rate-42, gb-workout-speed-42
```

This lets Kata match the HR, speed and cadence records to their session by the shared `summaryId`, without relying on the time window.

### Huawei workouts

`HuaweiCoordinator.getActivityTrackProvider()` returns `HuaweiActivityTrackProvider`. That class:

1. Reads `HuaweiWorkoutDataSample` rows (per-sample HR, speed, cadence, step length, altitude, ...) and turns them into points (`HuaweiWorkoutGbParser.buildActivityPointsFromSamples`).
2. Parses the raw GPS file (`rawGpsFileLocation`) with `HuaweiGpsParser` if one exists, and merges the metrics onto the located points by second (`mergeDetailSamples`).
3. With no GPS file, returns the metric-only points. The detailed path still runs, so HR and speed samples still reach Health Connect, but with no route.

```java
if (gpsParsed != null && gpsParsed.length > 0) {
    // GPS workout (e.g. outdoor hike/ride): merge the rich metrics onto the located points ...
} ...
if (!detailPoints.isEmpty()) {
    // No GPS (indoor/treadmill): expose the rich per-sample stream on its own so the
    // detailed sync still exports per-sample speed and heart rate.
```

So **for Huawei, a route is written whenever the watch recorded a GPS file**, and HR, speed and cadence samples are written for every workout that has detail samples.

### Versions (from `CHANGELOG.md`, release dates from the Codeberg tags API, commit history of `RecordedWorkoutSyncer.kt`)

| What | Version | Evidence |
|---|---|---|
| Health Connect sync, including `ExerciseSessionRecord` with `exerciseRoute` | **0.89.0** (2026-02-08) | First commit `aea638d4be` ("Adding HealthConnect sync for: ... Exercise ...") already has `ExerciseRoute(locationPoints)` |
| Route sanitising (prevents a crash on bad points) | 0.92.x / 0.93.0 | commit `7832f8a4a8` (2026-05-27); changelog 0.93.0: "Fix sync of GPS route for some devices", "Fix sync of very long GPS routes" |
| **Huawei per-sample HR, speed, cadence and altitude in the track** (needed for HR and speed samples in Health Connect) | **0.93.0** (2026-08-10) | commit `4d147eab4e`; changelog: "Huawei: Add per-sample workout metrics (HR, speed, cadence, altitude) into activity track" |
| Per-point step cadence | 0.95.0 (2026-10-08) | commit `a2cba19734` |
| Summary distance as one record per workout | 0.95.0 | commit `e3ac980a36` |
| Huawei: missing altitude fixed in GPX and Health Connect | 0.95.0 | changelog |
| Latest release | 2026.11.1 (2026-11-07) | tags API |

Recommendation: Gadgetbridge **0.95.0 or later**, ideally 2026.11.1. Workouts synced to Health Connect with an older version keep their older, thinner records. Gadgetbridge has a Health Connect reset and re-sync (`activities/HealthConnectResetDialogFragment.kt`) that may rewrite them (unverified how far back it goes).

### Route depends on the watch getting a GPS fix

- The Watch Fit SE run already checked had no track (see `spec.md`, "Checked so far").
- Codeberg issue [#3928 "Implement Huawei health aGPS update"](https://codeberg.org/Freeyourgadget/Gadgetbridge/issues/3928) is still **open** (last comment 2026-11-26). Gadgetbridge sends a rough location and the time (PR [#5444](https://codeberg.org/Freeyourgadget/Gadgetbridge/issues/5444): "can be used to speed up the GPS"), but not Huawei's assisted-GPS files. In that thread, a maintainer says #5444 "works if you set lat and long in the settings ... can speed up a little".
- Practical effect: wait for a GPS fix on the watch before starting. Without a fix there is no route, so Kata must treat the route as optional, as the spec already says.
- Unverified: that the Watch Fit Special Edition has built-in GPS (no primary source checked).

## 2. What Kata needs to read the route and samples

Kata already uses `androidx.health.connect:connect-client:1.1.0` (`app/android/app/build.gradle`). Everything below exists in 1.1.0 stable:

- `ExerciseRouteRequestContract`: "Added in 1.1.0" ([reference](https://developer.android.com/reference/kotlin/androidx/health/connect/client/contracts/ExerciseRouteRequestContract)). It first shipped in 1.1.0-alpha03, together with `ExerciseRouteResult` ([release notes](https://developer.android.com/jetpack/androidx/releases/health-connect)).
- `HealthPermission.PERMISSION_READ_EXERCISE_ROUTES` = `android.permission.health.READ_EXERCISE_ROUTES` ([reference](https://developer.android.com/reference/kotlin/androidx/health/connect/client/permission/HealthPermission)).
- No upgrade is needed. The latest versions are 1.1.0 stable and 1.2.0-alpha06 (2026-08-26). Nothing in 1.2 is needed for this.

### Manifest (`app/android/app/src/main/AndroidManifest.xml`)

Add these to the five existing reads:

```xml
<uses-permission android:name="android.permission.health.READ_SPEED" />
<uses-permission android:name="android.permission.health.READ_STEPS_CADENCE" />      <!-- optional -->
<uses-permission android:name="android.permission.health.READ_ELEVATION_GAINED" />   <!-- optional -->
<uses-permission android:name="android.permission.health.READ_EXERCISE_ROUTES" />
```

Note the spelling: `READ_EXERCISE_ROUTES` is plural and `WRITE_EXERCISE_ROUTE` is singular ([exercise routes guide](https://developer.android.com/health-and-fitness/guides/health-connect/develop/exercise-routes)).

### Permission behaviour

- Speed, cadence and elevation use the normal `PermissionController.createRequestPermissionResultContract()`, which `HealthPlugin.kt` already uses. Add them to the `permissions` map.
- The route read permission is special. From the `PERMISSION_READ_EXERCISE_ROUTES` reference:
  > "This permission can't be granted via the standard permission request mechanism, and can only be granted by a user in Settings, or via the dialog launched by `ExerciseRouteRequestContract`. When this permission is granted, the app can read exercise routes without user interaction, however reading apps must be in the foreground unless `READ_HEALTH_DATA_IN_BACKGROUND` is also granted."
- The guide also says: "Your app can't read exercise route data created by other apps when it runs in the background ... Health Connect returns an `ExerciseRouteResult.ConsentRequired` response, even if your app has Always allow access." Kata only imports in the foreground, so this does not matter.

### Read flow (from the reference sample)

```kotlin
val session = client.readRecord(ExerciseSessionRecord::class, recordId).record
when (val r = session.exerciseRouteResult) {
    is ExerciseRouteResult.Data -> r.exerciseRoute.route        // List<ExerciseRoute.Location>(time, lat, lon, altitude?, accuracies?)
    is ExerciseRouteResult.ConsentRequired -> requestRoute.launch(recordId) // ExerciseRouteRequestContract: input = session id, output = ExerciseRoute?
    is ExerciseRouteResult.NoData -> Unit                        // the watch had no GPS fix
}
```

Kata implementation notes:

- `HealthPlugin.kt` is a Capacitor plugin. Launching the contract needs an activity result, using Capacitor's `startActivityForResult(call, intent, "callbackName")` with `@ActivityCallback`. Use `ExerciseRouteRequestContract().createIntent(context, recordId)` and `parseResult(resultCode, data)`.
- Unverified: whether `readRecords` (the list read Kata uses today) includes route data for another app's sessions. The docs' samples only read the route through `readRecord(id)`. Read each session by id when opening its details, or right after import.
- Better experience: the owner turns on "Always allow" for exercise routes once, either in Health Connect settings > App permissions > Kata, or through the first per-session dialog (the dialog offers it, unverified wording). After that, foreground reads return `Data` with no dialog.
- `ExerciseRouteResult.ConsentRequired` holds no data. Each route has to be requested through the dialog or the always-allow grant.

### What Gadgetbridge must have once

In Health Connect > App permissions > Gadgetbridge, everything under Workouts must be allowed, **including "Exercise route"**. Gadgetbridge requests `PERMISSION_WRITE_EXERCISE_ROUTE` together with the other workout permissions (`HealthConnectPermissionManager.kt`, `HealthConnectDataType.WORKOUTS`), but if route writing is denied, `exerciseRoute` stays null with no error. "Detailed workout sync" must also stay on.

## 3. Other ways to get data from Gadgetbridge (no Internet)

Gadgetbridge has no content provider for workouts. The only exported provider is `.contentprovider.PebbleContentProvider` (`app/src/main/AndroidManifest.xml`). Its raw Huawei GPS files sit in Gadgetbridge's private app storage, which Kata cannot read. That leaves exported files plus intents.

### a) GPX auto-export (per workout, automatic)

- Code: `export/AutoGpxExporter.java`. For Huawei it is called from `HuaweiSupportProvider.autoExportWorkout()` after each workout sync, only if at least one point has a location:
  ```java
  if (exportTrack != null && exportTrack.getAllPoints().stream().anyMatch(p -> p.getLocation() != null)) {
      AutoGpxExporter.doExport(getContext(), getDevice(), summary, exportTrack);
  }
  AutoFitExporter.doExport(getContext(), getDevice(), summary, exportTrack);
  ```
- It writes to a Storage Access Framework tree the user picks (`gpx_auto_export_directory`, written with `DocumentFile.fromTreeUri`). The file name is `<ISO start time>-<activity>.gpx`, and an existing file is never overwritten.
- The GPX uses the same merged Huawei track as Health Connect. Each point has lat, lon, ele, time and the Garmin `gpxtpx:TrackPointExtension` with `hr`, `cad` and `speed` (`export/GPXExporter.java`).
- Available since 0.91.0 ("Add auto export of gpx files"). Since 0.95.0 it merges the Huawei metrics in ("Huawei: Merge workout metrics into auto-export FIT/GPX").
- Docs: [gadgetbridge.org auto-export](https://gadgetbridge.org/internals/automations/auto-export/): "exports a GPX track when a new GPS activity syncs".
- Owner setup: Gadgetbridge > Settings > Automations > GPX auto-export: enable it, choose a folder (for example `Documents/Gadgetbridge/gpx`), and choose all devices or the watch. In Kata: pick the same folder once (`ACTION_OPEN_DOCUMENT_TREE` + `takePersistableUriPermission`), then on sync list new `.gpx` files and parse them.
- Gives: route, HR, cadence and speed per point. Workouts without GPS get no GPX.

### b) FIT auto-export (per workout, automatic, also without GPS)

- `export/AutoFitExporter.java` + `export/FitExporter.java`. A FIT file is written for every new workout, even without GPS (changelog 0.95.0: "Huawei: Auto-export FIT for workouts without GPS"). The name is `<start>-<activity>.fit`.
- `FitExporter` writes Lap messages from track segments (`buildLap`). Unverified: whether the Huawei per-km pace table becomes FIT laps. It does not look like it.
- Kata would need a FIT decoder, so this is more work than GPX. It only adds value for workouts without GPS, and Health Connect already covers those.

### c) Database auto-export (periodic SQLite file)

- `database/DatabaseExportWorker.kt` copies the whole database (`databaseManager.exportDB`) to a SAF location (`auto_export_location`) on an interval. Docs: "only includes the activities database as a SQLite file".
- Useful tables (schema in `GBDaoGenerator/.../GBDaoGenerator.java`):
  - `BASE_ACTIVITY_SUMMARY` (`summaryData` JSON, which also holds the watch's own pace table, `paces_table_*`)
  - `HUAWEI_WORKOUT_SUMMARY_SAMPLE`
  - `HUAWEI_WORKOUT_DATA_SAMPLE` (timestamp, heartRate, speed, cadence, stepLength, altitude, ...)
  - **`HUAWEI_WORKOUT_PACE_SAMPLE`** (`paceIndex`, `distance`, `pace` in s/km, `type`): the watch's own per-km splits, which are not in Health Connect.
- **No GPS route.** The Huawei route lives in a separate raw file (`rawGpsFileLocation`), not in the database.
- The schema is internal to Gadgetbridge and changes between versions (it is at `GadgetbridgeUpdate_83+`). Kata would need a SQLite reader on a file of several MB. This is fragile.
- Owner setup: Gadgetbridge > Settings > Automations > Database export: enable, choose a location and an interval. Kata reads the file through a persisted SAF grant.

### d) Intent API (triggers only, no data)

- `externalevents/IntentApiReceiver.java`, documented at [gadgetbridge.org Intent API](https://gadgetbridge.org/internals/automations/intents/):
  - `nodomain.freeyourgadget.gadgetbridge.command.ACTIVITY_SYNC` (optional `dataTypesHex`) needs `intent_api_allow_activity_sync`. When done, it broadcasts `...action.ACTIVITY_SYNC_FINISH` with no extras.
  - `...command.TRIGGER_DATABASE_EXPORT` needs `intent_api_allow_trigger_export`. It broadcasts `...action.DATABASE_EXPORT_SUCCESS` / `_FAIL` when `intent_api_broadcast_export` is on.
  - `...command.TRIGGER_ZIP_EXPORT`: same pattern.
- None of these carry data. They can only make "Sync now" in Kata first ask Gadgetbridge to fetch from the watch, wait for `ACTIVITY_SYNC_FINISH`, and then read Health Connect. Sending a broadcast needs no Internet permission. The receiver must be registered at runtime, and on Android 14 with `RECEIVER_EXPORTED`, since the broadcasts are implicit (unverified whether Gadgetbridge restricts them to a package; the code calls `sendBroadcast(intent)` with no package).
- Owner setup: Gadgetbridge > Settings > Developer options > Intent API: enable it and allow "activity sync".

## 4. What Kata can compute

All of this belongs in a pure TS module (records in, numbers out), tested like the import rules, with no Android code.

**Per-km splits from a route.** Sum the haversine distance between consecutive `ExerciseRoute.Location` points. When the running total crosses k × 1000 m, interpolate the time linearly between the two points. The split time is the difference between successive crossings, and the last partial km is reported with its distance. GPS distance usually differs from the watch's summary distance (the `DistanceRecord`), so scale the cumulative distance so the total matches the watch total. That way splits add up to the distance shown. Drop points with large `horizontalAccuracy` and points that imply impossible jumps (for example over 10 m/s on foot) before summing.

**Splits without a route (from `SpeedRecord` samples).** Integrate the speed over time (trapezoid between samples, capping gaps of more than about 30 s) to get the cumulative distance, scale it to the summary distance, then apply the same km-crossing interpolation. Sample spacing for Huawei is the spacing of `HuaweiWorkoutDataSample` rows. Unverified, probably 5 to 10 s. With only the aggregate path (one average speed sample), show only the average pace.

**Pace curve.** Pace = 1000 / speed (s/km), taken from the speed samples or from route-derived speed. Smooth it with a rolling window of about 30 s. Hide values above a walking floor (for example over 20 min/km) as stopped.

**Heart rate over time.** Use the `HeartRateRecord` samples Kata already reads (thinned to one point per 10 s, as the spec requires).

**HR zones.** Compute the time in each zone by summing the intervals between consecutive HR samples and giving each interval to the zone of its starting sample. Cap gaps at about 30 s. The zone limits come from a max HR: one the user enters, the highest seen, or 220 − age as a default. Five bands at 50–60, 60–70, 70–80, 80–90 and 90–100 % of max is the usual scheme. Gadgetbridge stores Huawei's `hrZoneType` (max-HR or HRR based), but it is not in Health Connect.

**Also possible:**
- Elevation profile from route altitudes.
- Cadence curve from `StepsCadenceRecord`.
- Moving time: time with speed above a threshold.

**Map.** Kata has no INTERNET permission, so it cannot load map tiles. Without tiles the route can be drawn as a plain shape (an SVG polyline on the screen's own background) with start and end markers. A real map needs bundled offline tiles or the Internet permission back, which would be a design decision. `spec.md` lists "GPS map" as out of scope today.

## 5. Recommendation (ranked)

1. **Health Connect detailed sync, read by Kata. Recommended.**
   - Gets: route (when the watch had a fix), HR, speed and cadence samples, distance, elevation and calories. Kata computes splits, the pace curve and HR zones.
   - Effort: medium. Kotlin changes:
     - 4 manifest permissions and map entries.
     - Read `SpeedRecord`, `StepsCadenceRecord` and `ElevationGainedRecord` in the window, as is already done for HR.
     - Route via `readRecord(id)` + `ExerciseRouteRequestContract` through a Capacitor activity callback.
   - TS changes: the splits, pace and zones module, the details screen (ticket 09 design, then 10), and storage for the route and series. A new table, or fields on activity, must exist in both builds and the backup format, as `spec.md` requires.
   - One-time owner setup:
     1. Update Gadgetbridge to 0.95.0 or later (2026.11.1).
     2. Health Connect > Gadgetbridge: allow all workout types, including Exercise route.
     3. Gadgetbridge > Health Connect: keep "Detailed workout sync" on.
     4. In Kata, grant the new reads and choose "Always allow" for exercise routes.
     5. On the watch, wait for the GPS fix before starting a run.
   - Stays inside the spec's rule "Kata reads Health Connect, not Gadgetbridge", and works with any other app that writes routes.
2. **GPX auto-export folder.** Only as a fallback if the route turns out to be missing from Health Connect while Gadgetbridge shows it. It gives the same route, HR, cadence and speed for GPS workouts. Effort: medium (SAF folder grant, GPX parser, matching files to imported workouts by start time). Setup: enable GPX auto-export in Gadgetbridge and pick the same folder in Kata. Downside: it ties Kata to Gadgetbridge, which the spec avoids.
3. **Intent API sync trigger.** An optional add-on to option 1. "Sync now" in Kata asks Gadgetbridge to fetch from the watch, then reads Health Connect after `ACTIVITY_SYNC_FINISH`. Effort: small. Setup: enable the Intent API and "allow activity sync" in Gadgetbridge's developer options.
4. **Database auto-export.** Not recommended. It is the only source of the watch's own per-km pace table, but it has no route, the schema is internal and changes between versions, and it is large and periodic. Use it only if the watch's exact split values must match Gadgetbridge to the second.

First step before building: check by hand on the phone. Make one outdoor walk with a GPS fix, sync with Gadgetbridge 2026.11.1, then look in Health Connect > Data > Exercise at whether the session shows a route, and under Speed at whether there are per-sample values. That confirms option 1 for this watch before any design work.
