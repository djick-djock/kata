# 08: Watch data settings and sync

**What to build:** A "Watch data" section in Settings (Android only): connect, choose the source app, sync now, last sync. Import also runs on open and on return.

**Blocked by:** 06, 07

Scope: android
Status: done

Uses the existing Settings rows and buttons. Show the owner a design before building it: it is a new section.

- [x] The owner approved the design (used on the phone, 2026-12-02: "tout fonctionne")
- [x] Connect, denied, partial access, unavailable and no-workouts states each say what to do next
- [x] Choosing a source is required before the first import; changing it affects new imports only
- [x] Shows when the last sync was and how many workouts it added
- [x] Import never delays opening the app, and never runs during a session
- [x] Disconnect stops imports and keeps the activities
- [x] Not present in Kata Light
- [x] A new run appears in History after Gadgetbridge syncs and Kata opens (checked on the phone)

## Notes

- Built before the design was approved, at the owner's request, with existing rows, buttons and the bottom sheet only. The owner still has to approve the look.
- `sync.ts` waits until a workout is 60 seconds old, because apps write a workout and its measures one after the other and an import is final. While Kata is open it tries again a minute later.
- Shared change: History and the Home week follow the database (`liveQuery`), so an import shows without leaving the screen. Shared screens place the section through `src/platform/extras.tsx`.
- Passed on the emulator: refuse, partial access, choose, import with all measures, sync twice, import on return, History updating while open, change sheet, disconnect, reconnect, access removed. Deleted workouts staying deleted is covered by tests.
- Not seen for real: no-workouts state, Health Connect unavailable or needing an update.
