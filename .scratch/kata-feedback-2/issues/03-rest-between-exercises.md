# 03: Automatic rest between exercises in a block

Status: needs-triage
Scope: common

**What to build:** Stretch routines such as After run stretch go from one exercise to the next with no time to change position. The owner wants a short pause (about 5 s) between exercises without adding a rest step after each one by hand. Some blocks (warm-up: jumping jacks, high knees) must stay continuous, so it must be per block, not global.

**Recommendation:** a block setting "Rest between exercises" with Off (default, keeps today's behaviour) or a duration (5 s, 10 s, 15 s, custom). The player inserts the rest automatically between steps of that block, with the same rest screen and cue as an existing Rest step, showing the next exercise name. Manual rest steps stay available for special cases. Also set it on the shipped stretch routines (After run stretch and similar) so the owner gets it without editing.

Why not the alternatives: adding a rest after every exercise works today but is tedious and clutters the list; a global setting would break warm-ups.

**Owner answers (round 2, 2026-12-16):**
- **Between blocks:** wanted as an option. Two ways, to settle at implementation: a routine-level setting ("Rest between blocks", Off by default) or adding a Rest step by hand (works today). Recommendation: routine-level setting, since a block change is a natural moment to reposition.
- **Between sides (right then left):** the existing Settings value "Switch pause" (default 5 s, saved in the profile) is exactly right and stays the default. New: it can be changed for one session when starting the routine (quick choice such as 3, 5 or 7 s, plus custom), without changing the profile default. Reason: sometimes changing sides takes longer.
- **Rest between exercises:** same idea. The profile holds the default; the block setting overrides it; a play-time choice adjusts one session. Precedence to confirm at implementation: play-time choice > block setting > profile default.
- **Extend a rest mid-workout:** not now; the pause button is enough.

**Still open:**
- Is the rest between exercises set per block only, or does the profile also hold a default value for new blocks?
- Where does the play-time choice live: on the Play button's confirmation, or a small sheet before the first step?

- [ ] Block has a "Rest between exercises" setting, default Off
- [ ] Optional "Rest between blocks" on the routine, Off by default
- [ ] Switch pause (between sides) can be adjusted for one session at start; the profile value is untouched
- [ ] Player inserts the rest between steps and counts it in total time and "x left"
- [ ] Routine view and builder show the rest (e.g. "+5 s between exercises"); the total duration updates
- [ ] Existing routines load unchanged (field optional, default Off); no Dexie migration beyond the optional field, and backups made before and after restore in both directions
- [ ] Shipped stretch routines updated, and starter routine updates do not overwrite the owner's changes
- [ ] Data tests for save/load and backup round trip; player test for the sequence with and without rest

**Blocked by:** the two open questions above (small; can be settled with the prototype)

## Comments
