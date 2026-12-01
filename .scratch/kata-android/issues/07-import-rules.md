# 07: Workout import rules

**What to build:** The pure module that turns workouts into activities by the "Import rules" in the spec, and the write to the database.

**Blocked by:** None (can start immediately)

Scope: android
Status: ready-for-agent

- [ ] Every rule in the spec has a test, including a run with no distance and no heart rate
- [ ] Importing the same workouts twice changes nothing
- [ ] Editing or deleting an imported activity survives the next import
- [ ] Manual overlap and Kata session overlap are tested at, under and over half
- [ ] Activities hold calories as an optional field; existing rows and old backups still load
- [ ] Ignored ids travel in backups and import into Kata Light
- [ ] Imported runs count in streak, calendar and stats
