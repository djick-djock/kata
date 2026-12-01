# 08: Watch data settings and sync

**What to build:** A "Watch data" section in Settings (Android only): connect, choose the source app, sync now, last sync. Import also runs on open and on return.

**Blocked by:** 06, 07

Scope: android
Status: ready-for-agent

Uses the existing Settings rows and buttons. Show the owner a design before building it: it is a new section.

- [ ] The owner approved the design
- [ ] Connect, denied, partial access, unavailable and no-workouts states each say what to do next
- [ ] Choosing a source is required before the first import; changing it affects new imports only
- [ ] Shows when the last sync was and how many workouts it added
- [ ] Import never delays opening the app, and never runs during a session
- [ ] Disconnect stops imports and keeps the activities
- [ ] Not present in Kata Light
- [ ] A new run appears in History after Gadgetbridge syncs and Kata opens (checked on the phone)
