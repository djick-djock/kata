# Routine view and starter routines

Scope: common (web and Android get both).

Owner feedback (2026-12-01): opening a routine always lands in the editor, which is slow to scroll when you only want to see what the routine holds, and odd right after playing it. And a new user (or the owner after a reinstall) should get a set of ready-made routines without importing a backup by hand.

## 1. Routine view

- Tapping a routine card, "Back to routine" on Session complete, and closing the player before it starts all open a **read-only view** at `/routines/:id`.
- The view shows what the builder shows, without any editing control: category, name, blocks and total length; every block open, with its rounds, rests and steps (drawing, name, per side, work pill, rest pill).
- Tapping a step opens its details (same layer as in the builder).
- Top bar: Back, Pin, **Edit**. Bottom: **Step by step** and **Play all**, as in the builder.
- The editor moves to `/routines/:id/edit`. A new routine (blank, template, copy, Add to routine) opens straight in the editor. Back or Save in the editor returns to the view; delete returns to the list.

## 2. Starter routines

Ready-made, complete routines, different from the existing timing **templates** (Intervals, Tabata, Stretch flow), which leave the moves empty.

- One JSON file in the repo, `app/src/routines/starters.json`, bundled into both builds. The web app gets a new set with each deploy, Android with each new APK. Nothing is fetched at run time: the Android build has no Internet access on purpose.
- First set: the owner's routines, all but "Upper strength" (it needs a pull-up bar, dip bars, bands and a kettlebell). Each starter has a stable `id`. Changes are found by comparing content (a fingerprint without ids, dates or pin), so editing the file is all it takes to ship a new version.
- **Offer**: the Routines list and Home show "Add starter routines" when there is no routine. The New routine sheet always has a "Starter routines" option.
- **Install** adds each missing starter as a normal routine, marked with the starter id and a fingerprint of its content at install. A starter routine already present and unchanged by the user is updated in place (pin and last played are kept). One the user has changed is not touched without asking: a sheet lists them, each with **Replace** or **Keep mine**.
- A routine the user deleted is added again only when they install again.
- Routines from before this feature with the same name as a starter count as that starter: identical content is just marked, different content is asked about.
- No schema change: the mark is an optional `starter` field on the routine row, so backups keep working both ways.
