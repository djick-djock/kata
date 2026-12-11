# 04: Home — Latest tiles push pinned routines down

Status: needs-triage
Scope: common

**What to build:** After a run the owner's first reflex on Home is to start the pinned After run stretch, but the "Latest" tiles (one per activity and routine type) take so much height that the pinned routines are below the fold and the tap lands on History instead. Starting a routine is the main action of Home and must be reachable without scrolling.

**Proposed options (to prototype and compare, owner chooses):**
- A. Pinned routines first, Latest second. Simplest; Latest scrolls below.
- B. Latest becomes one horizontal scrolling row of compact tiles (type icon, "2 h ago", one key number) above or below the pinned routines.
- C. Latest as a compact list, one line per type, collapsed after the first 3 with "Show all".
- D. B plus A: pinned routines on top, compact Latest row underneath.

My recommendation: D. Starting a routine is the primary action, and a single row keeps Latest visible without hiding anything.

- [ ] Prototypes of the options with the real data (several activity types, several pinned routines)
- [ ] Owner picks one; chosen layout built
- [ ] At 360 x 640 px, at least the first pinned routines are visible without scrolling
- [ ] Tapping a Latest tile still opens its details; the horizontal row (if chosen) is reachable by keyboard and by swipe
- [ ] Checked headless in light and dark, with an empty state (no activity yet)

**Blocked by:** None

## Comments
