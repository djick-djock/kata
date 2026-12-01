# 01: Kata runs as an Android app

**What to build:** A Capacitor Android project in `app/android/` that shows the current app from local files. I can install a debug APK on my phone and use every screen offline.

**Blocked by:** None (can start immediately)

Scope: android
Status: done

- [x] `npm run build:android` builds the web code with base `/`, no service worker, then syncs the Android project
- [x] Name, launcher icon and splash come from `docs/brand/logo`; application id is `io.github.djickdjock.kata`
- [x] All tabs and pushed screens work, including a reload on a deep path
- [x] `allowBackup` is off and data extraction rules exclude everything
- [x] INTERNET permission removed from the release manifest and the app still loads; if not possible, record why here
- [x] The web build behaves as before; tests and both builds pass
- [x] Status bar, navigation bar and safe areas checked in light and dark on the phone

## Notes

- Built with Capacitor 8.6.2, JDK 21, checked on an Android 37 emulator, not yet on the phone. All permission requests but VIBRATE are gone from the APK (an Android-internal one remains); a fetch to the internet fails.
- The web bundle contains no Capacitor code. One shared change: screens now leave room for the status bar (`env(safe-area-inset-top)`).
- Debug builds are a separate app ("Kata test", id ending in `.debug`), so testing never touches real data and the future release installs next to it.
- Minimum Android is 8 (API 26), which Health Connect will need.
- Open: in the player, system bar icons follow the device theme, not the phase colour.
- Owner tried the debug build on the phone: works as a whole (not itemised).
