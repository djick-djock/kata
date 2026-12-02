# 03: Automatic checks for both builds

**What to build:** A change that breaks either build cannot reach the published app unnoticed.

**Blocked by:** 01

Scope: common
Status: ready-for-agent

- [ ] A GitHub workflow runs tests, the web build and the Android debug build on pull requests
- [x] The Android build also runs on pushes to `main`; its failure does not hold back the Pages deploy
- [x] A check fails if the web bundle contains code from `app/src/health/`
- [x] A check fails if a screen in `app/src/screens/` imports Capacitor directly
- [x] No APK is published from this repo

## Notes

- `.github/workflows/checks.yml` runs on pull requests and on `main`, apart from the Pages deploy. First run on GitHub, on the push of d0d9283 to `main`: tests, web build and Android debug build passed, and the Pages deploy ran on its own. A run on a pull request is still to be seen, so the first item stays open. The same commands passed in a fresh clone.
- The web build itself fails when code from `src/health` or Capacitor is in the bundle (`vite.config.ts`), so the Pages deploy is covered too. Tried with an import added on purpose.
- `src/platform/scope.test.ts` fails when anything outside `src/platform` and `src/health` mentions Capacitor or `__ANDROID__`. Tried the same way.
