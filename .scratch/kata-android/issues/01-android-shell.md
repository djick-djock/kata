# 01: Kata runs as an Android app

**What to build:** A Capacitor Android project in `app/android/` that shows the current app from local files. I can install a debug APK on my phone and use every screen offline.

**Blocked by:** None (can start immediately)

Scope: android
Status: ready-for-agent

- [ ] `npm run build:android` builds the web code with base `/`, no service worker, then syncs the Android project
- [ ] Name, launcher icon and splash come from `docs/brand/logo`; application id is `io.github.djickdjock.kata`
- [ ] All tabs and pushed screens work, including a reload on a deep path
- [ ] `allowBackup` is off and data extraction rules exclude everything
- [ ] INTERNET permission removed from the release manifest and the app still loads; if not possible, record why here
- [ ] The web build behaves as before; tests and both builds pass
- [ ] Status bar, navigation bar and safe areas checked in light and dark on the phone
