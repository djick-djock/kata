# 07: Workout import rules

**What to build:** The pure module that turns workouts into activities by the "Import rules" in the spec, and the write to the database.

**Blocked by:** None (can start immediately)

Scope: android
Status: done

- [x] Every rule in the spec has a test, including a run with no distance and no heart rate
- [x] Importing the same workouts twice changes nothing
- [x] Editing or deleting an imported activity survives the next import
- [x] Manual overlap and Kata session overlap are tested at, under and over half
- [x] Activities hold calories as an optional field; existing rows and old backups still load
- [x] Ignored ids travel in backups and import into Kata Light
- [x] Imported runs count in streak, calendar and stats

## Notes

- `app/src/health/import.ts` holds the rules (`planImport`, `readFrom`), `app/src/health/store.ts` applies them in one transaction (`importWorkouts`). Nothing calls them yet (ticket 08).
- No schema change: `calories` is an optional field, the ledger is the settings row `health.handled`. The activity form keeps calories when editing.
- Ticket 06 must return lower-case Health Connect type names (`running_treadmill`), ms timestamps, metres and kcal, and leave missing measures out. Ticket 08 passes the source's "chosen on" time to `readFrom` as `notBefore`.
- Workouts skipped because of a Kata session are in the ledger with outcome `session`, for the daily heart rate spec.
- Found on the phone: Gadgetbridge makes a workout's id from a number it starts again when the watch is paired again, so a new walk came with the id of an earlier run and replaced it in Health Connect. A workout is now known by its id and its times: same id at another time is another workout, imported under a new activity id, and the earlier activity stays.
