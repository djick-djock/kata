# 05: Group a run and its stretch as one workout in Latest

Status: needs-triage
Scope: common

**What to build:** The owner runs (logged by the watch, imported as an activity) and straight after does the After run stretch routine. Today Home shows them as two separate Latest tiles. They want them to read as one workout: "Run + stretch". The same applies to two routines done back to back (for example a workout then a stretch).

**Proposed behaviour (to prototype and confirm):**
- Two sessions are grouped when the second starts shortly after the first ends (suggest a gap of 30 minutes or less, same day). Works for activity + routine, routine + activity and routine + routine.
- Home Latest shows one tile for the group: combined title ("Run + After run stretch"), total time, and the key numbers of each part. Tapping opens a group view listing the parts, each opening its own details.
- History and the calendar use the same grouping, or at least stay consistent. Streak and stats do not change: each part still counts as before, and a group counts as one day.
- Manual control: the owner can ungroup, or group two sessions the rule missed. A simple "Group with previous / Ungroup" on a session's details.

**Data note:** prefer deriving groups at read time from start and end times, plus a small stored override (grouped or ungrouped) per session. No change to existing sessions, so no migration; the override field is optional and travels in backups.

**Open questions:**
- Is 30 minutes the right gap? (the watch run may end well before the stretch starts, after walking home)
- Should a group be a stored thing the owner can name, or purely automatic with manual override?

- [ ] Grouping rule agreed, with the gap configurable or at least easy to change
- [ ] Home Latest shows one tile per group; interacts with ticket 04 (compact row)
- [ ] Group view lists the parts; each part opens its own details
- [ ] History and calendar consistent with Home
- [ ] Streak, stats and counts unchanged; tests prove it
- [ ] Manual group and ungroup, kept in backups; old backups restore
- [ ] Prototype first, owner picks the look

**Blocked by:** None; design together with 04 (same Home area)

## Comments
