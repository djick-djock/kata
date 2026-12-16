Status: needs-triage
Scope: common

# Kata — feedback round 2 (after a week of real use)

Reported from the phone (Galaxy, Spotify playing) after real use of the player and Home. These are comments to log, not a build session yet. Each ticket is one change; none is started.

## Tickets

1. `01-player-landscape.md` — player layout adapts to landscape (phone sideways, tablet).
2. `02-player-bigger-exercise-image.md` — exercise image and name easier to read at a glance.
3. `03-rest-between-exercises.md` — automatic short rest between exercises, set once per block.
4. `04-home-latest-too-tall.md` — Home "Latest" tiles push pinned routines off screen.
5. `05-group-run-and-stretch-in-latest.md` — a run and the stretch right after it show as one workout.

## Decisions so far

- All four are `common`: they change shared screens and the routine data, so both builds get them.
- Screens are prototyped first (throwaway layouts to compare), then one is chosen, then built. The owner may also do the layouts in Claude Design.
- Owner confirmed (2026-12-16): the existing profile "Switch pause" (5 s) is the right default between sides; it should be adjustable for one session when playing. Rest between blocks wanted as an option. No extending a rest mid-workout.
- Implementation starts in a new conversation; prototypes are requested then, not before.
- Ticket 03 touches the routine data shape, so it needs a migration for existing data and must keep backups compatible.
