# 03: Automatic rest between exercises in a block

Status: needs-info
Scope: common

**What to build:** Stretch routines such as After run stretch go from one exercise to the next with no time to change position. The owner wants a short pause (about 5 s) between exercises without adding a rest step after each one by hand. Some blocks (warm-up: jumping jacks, high knees) must stay continuous, so it must be per block, not global.

**Recommendation:** a block setting "Rest between exercises" with Off (default, keeps today's behaviour) or a duration (5 s, 10 s, 15 s, custom). The player inserts the rest automatically between steps of that block, with the same rest screen and cue as an existing Rest step, showing the next exercise name. Manual rest steps stay available for special cases. Also set it on the shipped stretch routines (After run stretch and similar) so the owner gets it without editing.

Why not the alternatives: adding a rest after every exercise works today but is tedious and clutters the list; a global setting would break warm-ups.

**Open questions (needs-info):**
- Rest after the last exercise of a block too, or only between exercises? (suggest: between only; block change already has its own cue)
- Should the rest be skipped between the two sides of a one-sided exercise (right then left)? (suggest: yes, no rest between sides unless the owner wants a side-switch pause)
- Is a mid-session setting (extend rest) wanted? (suggest: no, later)

- [ ] Block has a "Rest between exercises" setting, default Off
- [ ] Player inserts the rest between steps and counts it in total time and "x left"
- [ ] Routine view and builder show the rest (e.g. "+5 s between exercises"); the total duration updates
- [ ] Existing routines load unchanged (field optional, default Off); no Dexie migration beyond the optional field, and backups made before and after restore in both directions
- [ ] Shipped stretch routines updated, and starter routine updates do not overwrite the owner's changes
- [ ] Data tests for save/load and backup round trip; player test for the sequence with and without rest

**Blocked by:** owner answers to the open questions

## Comments
