# 12: Asking for new Health Connect reads

**What to build:** when Kata adds read permissions in an update, the owner can grant them from Watch data in one or two taps.

Scope: android
Status: needs-triage

Found on the phone (2026-12-01): after the update that added speed, steps, cadence, elevation and routes, Health Connect's permission window opened and closed at once without showing them, and "Change access" opened Health Connect's home page rather than Kata's permissions. Granting by hand in Health Connect → App permissions → Kata test worked.

- [ ] Find why the request window closes (check the request contents, a denied-twice state, and what the Health Connect version expects)
- [ ] "Change access" asks first, then opens Kata's own page in Health Connect when asking does nothing
- [ ] Route: say where "Always allow" lives, in the app's words
- [ ] Checked on the phone
