# 06: Read workouts from Health Connect

**What to build:** A small native plugin that asks for permission and returns workouts with their distance, calories and heart rate.

**Blocked by:** 01

Scope: android
Status: ready-for-agent

Use AndroidX Health Connect in a local Capacitor plugin. Existing plugins were considered: Capawesome needs a paid plan, and the Capgo plugin's manifest declares write permissions. Neither documents routes.

- [ ] Reports: available, needs an update, or not available
- [ ] Asks only for read access to exercise, distance, calories and heart rate; works with a partial grant
- [ ] Includes the permission explanation screen Android requires, stating that data stays on the phone
- [ ] Lists the source apps that have workouts, and reads workouts by date and source, all pages
- [ ] Each workout carries id, source, type, title, start, end and whatever measures exist
- [ ] Clear errors for denied access and rate limits
- [ ] On the phone, a Gadgetbridge run comes back; list here which fields it has (names only, no values)
- [ ] No health values written to the log
