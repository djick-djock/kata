# 06: Read workouts from Health Connect

**What to build:** A small native plugin that asks for permission and returns workouts with their distance, calories and heart rate.

**Blocked by:** 01

Scope: android
Status: ready-for-agent

Use AndroidX Health Connect in a local Capacitor plugin. Existing plugins were considered: Capawesome needs a paid plan, and the Capgo plugin's manifest declares write permissions. Neither documents routes.

- [x] Reports: available, needs an update, or not available
- [x] Asks only for read access to exercise, distance, calories and heart rate; works with a partial grant
- [x] Includes the permission explanation screen Android requires, stating that data stays on the phone
- [x] Lists the source apps that have workouts, and reads workouts by date and source, all pages
- [x] Each workout carries id, source, type, title, start, end and whatever measures exist
- [x] Clear errors for denied access and rate limits
- [x] On the phone, a Gadgetbridge run comes back; list here which fields it has (names only, no values)
- [x] No health values written to the log

## Notes

- `HealthPlugin.kt` (AndroidX Health Connect 1.1.0), called through `app/src/health/bridge.ts`. Capacitor logging is off, because it prints what plugins return.
- Measures are read as records of the source app, not as Health Connect totals. Totals only count apps on its priority list, and the calorie total fills gaps with an estimate (seen on the emulator: 33 kcal instead of 312). `measures.ts` adds them up without counting overlaps twice.
- Checked on an Android 37 emulator with a throwaway app writing runs (distance, calories, heart rate per second, and a bare one).
- Open: a real Gadgetbridge run on the phone. Compare its distance and calories with Gadgetbridge's own screen.
- Not seen for real: the busy (rate limit) error, Android 13 and earlier.

- Phone, 2026-12-01 (Gadgetbridge, Huawei watch): a walk came back with id, source, type, title, start, end, distance, active and total calories, heart-rate samples, speed samples, steps, cadence and a GPS route. No elevation record for that walk.
