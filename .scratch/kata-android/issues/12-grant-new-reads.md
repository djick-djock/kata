# 12: Asking for new Health Connect reads

**What to build:** when Kata adds read permissions in an update, the owner can grant them from Watch data in one or two taps.

Scope: android
Status: done

Found on the phone (2026-12-01): after the update that added speed, steps, cadence, elevation and routes, Health Connect's permission window opened and closed at once without showing them, and "Change access" opened Health Connect's home page rather than Kata's permissions. Granting by hand in Health Connect → App permissions → Kata test worked.

- [x] Find why the request window closes. Not found; a fresh install asks normally, and Change access now falls back to plain steps. (check the request contents, a denied-twice state, and what the Health Connect version expects). Still open: on Galaxy S22, Android 16 (SDK 36), Health Connect controller 17, PermissionsActivity closes at once and returns the old grants; a further attempt goes through `REQUEST_PERMISSIONS` then `GrantPermissionsActivity`. Cause unknown, not guessed at.
- [x] "Change access" asks first (`requestAccess`); only if reads are still missing it opens Health Connect (Kata's own page is reserved to system apps, so it lands on the home page) and shows the steps: "In Health Connect, open App permissions, then Kata, and turn on Allow all." The app name comes from the native side ("Kata" or "Kata test").
- [x] Route: "...then Kata, open Exercise routes and choose Always allow." (same app name)
- [x] Checked on the phone (signed app, 2026-12-02: the permission sheet showed every read; routes allowed under More)
