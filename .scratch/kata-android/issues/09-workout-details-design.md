# 09: Design the workout details

**What to build:** A design to approve for how an imported workout looks. Today every activity opens as an edit form and is marked "Logged".

**Blocked by:** 06

Scope: common
Status: done

- [x] Two or three options for the details: duration, distance, pace, calories, average and maximum heart rate, heart-rate curve, and how to edit
- [x] How History tells an imported workout from a logged one
- [x] How it looks with no heart rate, no distance or no route
- [x] Kata Light shows the same screen when a backup brings such activities
- [x] The owner picks one; the choice is recorded here and in `docs/PRODUCT_SPEC.md`

## Decision

Three options were drawn (A route first, B numbers first, C tabbed sections). The owner chose **the visual style of option A with the tabs of option C**: no long scroll, every section one tap away.

- Header: back to History, type with its category dot, date and time range, an **Edit** text button.
- A fixed summary card above the tabs: distance, time, average pace (A's trio; missing values left out; pace only with a distance).
- Tabs **Summary · Splits · Heart · Route** (C's segmented bar in A's colours). A tab appears only when it has data; with only Summary there is no tab bar. The tab is kept in the URL (`?tab=`), switched with replace.
  - Summary: small route preview (opens Route) and heart-rate line with average and maximum (opens Heart); A's tiles (calories, elevation gain, cadence, steps, only those present); feel and notes ("Your notes"); the source line.
  - Splits: A's table (km, pace, bar, bpm; fastest km highlighted; partial last km labelled with its distance) and the pace curve.
  - Heart: average, maximum and the curve over time. No zones (no maximum heart rate is known).
  - Route: the route drawn on a plain card, start and finish, a scale bar. No map tiles, no network.
- Edit (imported): A's bottom sheet with type, feel and notes, and a locked note that measured values stay as measured. Manual activities keep the full Log activity form.
- History: imported activities show a watch icon and "Watch" in accent text; manual ones keep "Logged". Every activity opens the details screen.
- Same screen in both builds; an activity arriving by backup in Kata Light shows it too.

Mockup: `workout-details-options.html` (session scratchpad, not in the repo). Built in ticket 10.
