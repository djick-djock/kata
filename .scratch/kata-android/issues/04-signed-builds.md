# 04: Signed APK from a private repo

**What to build:** A private GitHub repo builds the signed APK from this repo's `main` and publishes it as a release I can install from my phone.

**Blocked by:** 01, 02

Scope: android
Status: ready-for-human

Needs the owner: create the private repo, create the signing key, keep a copy of the key and its password off GitHub, add them as secrets. An agent can write the workflow and the key instructions.

- [ ] Workflow runs by hand from the phone and once a day when `main` has new commits
- [ ] Tests pass before the APK is built; `versionCode` is the commit count on `main`
- [ ] A copy of the key and its password exists outside GitHub
- [ ] Installing build N+1 over build N keeps the data (checked on the phone)
- [ ] The key and passwords are in no commit and no log
