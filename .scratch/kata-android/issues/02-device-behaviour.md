# 02: Device behaviour matches the web app

**What to build:** Everything that depends on the browser works in the shell, behind `app/src/platform/`.

**Blocked by:** 01

Scope: android
Status: ready-for-agent

- [ ] Screen stays on during a session and sleeps after (native keep-awake if the web wake lock is not available)
- [ ] Beeps play over a music app without pausing it; vibration works (VIBRATE permission)
- [ ] Timer is right after switching app and after the screen was off
- [ ] Android back button: closes a sheet, goes back, leaves the app from Home; during a session it behaves like the player's close button
- [ ] Export opens the Android share sheet with the JSON file; import opens the file picker
- [ ] Video links open outside the app; copying a drawing request works
- [ ] Storage status text in Settings makes sense on Android
- [ ] Web behaviour unchanged; tests and both builds pass
- [ ] Every item above checked on the phone
