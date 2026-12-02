# 10: Build the workout details

**What to build:** The design chosen in ticket 09.

**Blocked by:** 07, 09

Scope: common
Status: ready-for-human

- [x] Matches the approved design, in light and dark, at 400 px wide
- [x] Missing values leave no empty boxes
- [x] Editing keeps heart rate, calories, route, source and id
- [x] Works in both builds; tests and both builds pass
- [ ] On the phone: open a real imported run, check each tab, Android back after switching tabs, and the edit sheet

## Notes

- Screen: `app/src/screens/ActivityDetails.tsx` at `/activity/:id`; pure rules (tabs, splits, chart paths, route projection, scale bar) in `app/src/activity/view.ts`, tested.
- `/log/:id` stays the full form for manual activities (Edit on their details screen opens it). Deleting from that form goes back past the details screen.
- The edit sheet also has "Delete activity" (not in the mockup), so an imported workout can still be removed as before; the import ledger keeps it from coming back.
- Charts and the route are inline SVG, no library and no network. The route uses an equirectangular projection scaled by cos(latitude); the finish is drawn as a ring so a loop shows both ends.
- Chart y ranges have a minimum span (pace 2 min/km, heart rate 40 bpm) so a steady run reads as steady.
- A heart rate without a curve shows its average and maximum as tiles; Heart needs at least two samples.
