# 04: Signed APK from a private repo

**What to build:** A private GitHub repo builds the signed APK from this repo's `main` and publishes it as a release I can install from my phone.

**Blocked by:** 01, 02

Scope: android
Status: done

Needs the owner: create the private repo, create the signing key, keep a copy of the key and its password off GitHub, add them as secrets. An agent can write the workflow and the key instructions.

- [x] Workflow runs by hand from the phone and once a day when `main` has new commits
- [x] Tests pass before the APK is built; `versionCode` is the commit count on `main`
- [x] A copy of the key and its password exists outside GitHub
- [x] Installing build N+1 over build N keeps the data (checked on the phone: 0.1.58 over 0.1.55)
- [x] The key and passwords are in no commit and no log

## Notes

- Private repo `kata-android-builds` holds the workflow (`.github/workflows/build.yml`): checks out this repo's `main` with full history, runs `npm ci`, `npm test`, `npm run build:android`, then `assembleRelease` signed from its secrets, verifies the signature and publishes the APK as release `build-<commit count>`. It skips when that release exists.
- This repo only reads `KATA_KEYSTORE_FILE`, `KATA_KEYSTORE_PASSWORD`, `KATA_KEY_ALIAS` and `KATA_KEY_PASSWORD` from the environment (`app/android/app/build.gradle`); without them the release APK is unsigned.
- The key was made on the owner's Mac (PKCS12, RSA 4096, 100 years) in a folder outside the repo; the owner moves the key and password to their password manager.
- First signed release: Kata 0.1.47 (`build-47`). The owner saved the key and password in their password manager (2026-12-01). Still to check on the phone: installing a newer build over an older one keeps the data.
