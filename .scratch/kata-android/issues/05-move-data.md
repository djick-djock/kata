# 05: Move my data from the web app

**What to build:** My routines, history and settings move from the installed web app to Kata Android with the existing export and import.

**Blocked by:** 02, 04

Scope: common
Status: ready-for-agent

- [x] Test: a backup from each build imports into the other without loss
- [x] Short guide in `app/README.md`: export, install, import, check, then remove the web app if wanted
- [ ] Counts of routines, sessions and activities match before and after (checked on the phone)
- [x] The guide says the two apps do not sync with each other after the move

## Owner check on the phone (still open)

Done in code: tests in `app/src/backup/backup.test.ts` (full round trip, both directions, older backups) and the guide in `app/README.md`. Still to check with real data:

- Export from the installed web app on the phone (share sheet or Downloads), import into Kata Android, tap Replace everything.
- Compare before and after: number of routines, number of sessions and activities (History month totals, Active streak), the starter routines, any Health Connect activities.
- Confirm the file is easy to find from Android Chrome and that Kata Android can pick it.
