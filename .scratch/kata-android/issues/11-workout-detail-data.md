# 11: Workout detail data

**What to build:** Read and keep what Gadgetbridge shows for a walk or run: route, per-km splits, pace over time, cadence, elevation gain and steps. Data only; the screen is ticket 10, after the design (09).

**Blocked by:** 06, 07

Scope: android
Status: done

- [x] Reads speed, steps, step cadence and elevation gained; asks for them with the other reads; works with any partial grant
- [x] Reads a workout's route by its id: data, consent required or none, never failing the import
- [x] Reports `speed`, `steps`, `cadence`, `elevation` and `route` in the access status
- [x] Splits, pace, cadence, ascent and a simplified route computed in a pure, tested module
- [x] Stored as optional `details` on the activity; old rows and backups load; Kata Light imports a backup with details unchanged
- [x] A 60-minute run stays well under 100 KB (test: under 40 KB, with the heart rate)
- [x] Earlier imports get details on the next sync; user changes, manual activities and reused ids are left alone; a settling workout waits
- [x] Watch data names the new measures and says how to allow routes
- [x] No health value or position written to the log
- [x] On the phone: the one-time setup below, then a walk with a GPS fix shows a route in Kata's data (check with a backup file)
- [x] On the phone: the access sheet lists pace, steps, cadence and elevation; "Always allow" for routes appears in Health Connect, and `route` is then reported
- [x] On the phone: list which detail fields a Gadgetbridge run has (names only, no values): route, speed, steps, cadence, heart rate, distance, calories; no elevation on the first walk

## Owner's one-time setup (from the research)

1. Update Gadgetbridge to 0.95.0 or later (2026.11.1 is the latest).
2. Health Connect, App permissions, Gadgetbridge: allow every workout type, including Exercise route.
3. Gadgetbridge, Health Connect settings: keep "Detailed workout sync" on.
4. Kata, Settings, Watch data: allow the new reads when asked (Connect again, or Change access).
5. Health Connect, App permissions, Kata: set Exercise routes to Always allow.
6. On the watch: wait for the GPS fix before starting a walk or run. Without one there is no route (Gadgetbridge issue 3928 is still open).

## Notes

- Native: `HealthPlugin.kt` reads `SpeedRecord`, `StepsRecord`, `StepsCadenceRecord` and `ElevationGainedRecord` for the source app in the workout's window, and the route with `readRecord(ExerciseSessionRecord, id).exerciseRouteResult`. A failed route read answers "none" rather than failing the sync.
- The route permission is not in the request sheet: Health Connect only grants it in its settings or through `ExerciseRouteRequestContract`. connect-client 1.1.0 has the contract but no constant for the permission, so the plugin uses the string `android.permission.health.READ_EXERCISE_ROUTES` (the research said 1.1.0 had the constant; the build said otherwise).
- `requestRoute({ id })` opens the per-workout dialog (it may offer "Always allow"). Nothing calls it yet; it is for the details screen.
- `app/src/health/details.ts` holds the rules (module header). Splits come from the route when there is one, else from the speed samples, and are scaled to the distance the activity shows. An empty `details` means "read, nothing found".
- `details.routeBlocked` marks a workout whose route Kata could not read. Once `route` is reported, the next sync reads those again. Watch data only mentions routes when such a workout exists, so a watch without GPS never shows it.
- Storage: `details` is not indexed, so no Dexie version bump; a version is only needed to change stores or indexes, and old rows simply have no `details`. Backups need no format change.
- Shared change (common): the activity form keeps `details` when editing; `ActivityRow` and `activities.ts` carry the type.
- Merging with a manual activity fills empty details too, like heart rate, with splits scaled to the manual distance. Later syncs never touch manual activities.
- Unverified: whether Health Connect answers "consent required" for a workout with no route (then every workout would be marked until routes are allowed); the exact wording of the route dialog; Huawei's sample spacing (pace smoothing assumes 1 to 10 s).

## Phone check, 2026-12-01

- The walk imported earlier got its details on the next sync once Kata had the new reads and Exercise routes set to Always allow: route (248 points kept), splits, pace, cadence, steps. Detail screen shows all tabs.
- Before routes were allowed, Watch data correctly said one workout had a route Kata could not read.
- Problem: the new reads were never granted by the in-app request. Health Connect opened its permission window and closed it at once, and "Change access" opened Health Connect's home page instead of Kata's page. The owner granted them by hand in Health Connect. Follow-up: ticket 12.
- Still to compare: Kata's splits against Gadgetbridge for the same walk, and a run.

- 2026-12-02: in the signed app, a fresh Connect showed every read, routes were allowed under More, and a sync brought the GPS route. Comparing Kata's splits with Gadgetbridge's is left to everyday use; report a gap as a new ticket.
