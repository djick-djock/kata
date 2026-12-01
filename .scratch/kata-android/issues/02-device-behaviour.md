# 02: Device behaviour matches the web app

**What to build:** Everything that depends on the browser works in the shell, behind `app/src/platform/`.

**Blocked by:** 01

Scope: android
Status: done

- [x] Screen stays on during a session and sleeps after (native keep-awake if the web wake lock is not available)
- [x] Beeps play over a music app without pausing it; vibration works (VIBRATE permission)
- [x] Timer is right after switching app and after the screen was off
- [x] Android back button: closes a sheet, goes back, leaves the app from Home; during a session it behaves like the player's close button
- [x] Export opens the Android share sheet with the JSON file; import opens the file picker
- [x] Video links open outside the app; copying a drawing request works
- [x] Storage status text in Settings makes sense on Android
- [x] Web behaviour unchanged; tests and both builds pass
- [x] Every item above checked on the phone

## Notes

Owner tried the debug build on the phone and reported that everything works (not itemised). On the emulator:
- Passed: screen held on during a session and released after (also after a page reload), timer right after leaving the app, back button (sheet, player, Home), share sheet for export, file picker for import, backup restore, storage text.
- Not checked: sound with a music app, real vibration, screen off during a session, video links, copying a request.
- Back on the player's ready screen goes back like its close button. Layers register with `useBackHandler` in `app/src/platform/back.ts`.
