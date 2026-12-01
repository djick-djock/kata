# 03: Automatic checks for both builds

**What to build:** A change that breaks either build cannot reach the published app unnoticed.

**Blocked by:** 01

Scope: common
Status: ready-for-agent

- [ ] A GitHub workflow runs tests, the web build and the Android debug build on pull requests
- [ ] The Android build also runs on pushes to `main`; its failure does not hold back the Pages deploy
- [ ] A check fails if the web bundle contains code from `app/src/health/`
- [ ] A check fails if a screen in `app/src/screens/` imports Capacitor directly
- [ ] No APK is published from this repo
