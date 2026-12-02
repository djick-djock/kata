# 02: Starter routines

**What to build:** spec section 2.

Scope: common
Status: ready-for-agent

- [x] `starters.json` with the owner's routines but "Upper strength"
- [x] Install, update and conflict rules, unit tested
- [x] Offer on empty Routines and Home, option in the New routine sheet
- [x] Replace / Keep mine sheet for changed routines
- [ ] Owner tries it on the phone, with their own routines already there

## Notes

- To change the set, edit `app/src/routines/starters.json` (same shape as a routine in a backup, without ids). Never reuse or change a starter's `id`. A test checks that every exercise exists in the catalog.
