# Deploying the seller referral link

Everything is committed and verified locally. The push is blocked only on
GitHub credentials, which must come from you.

Project: `C:\Projects 2\wearai_2`
Commit:  `eba8bcd2  Seller referral links, backed by Firestore`

## Before you push

The remote `main` is 22 commits ahead of your local branch (it has an old
Android build workflow, APK uploads, and `?s=` referral handling in
`MainActivity.kt`). Your local branch is 4 commits ahead of it. So this is a
real merge, not a fast-forward.

## Steps

```bash
cd "C:/Projects 2/wearai_2"

# 1. Authenticate once (either one works)
git config --global credential.helper manager          # opens a login window
#   or, with a Personal Access Token as the password:
git config --global credential.helper store

# 2. Merge their work into yours
git pull --rebase origin main

# 3. Resolve conflicts (see below), then push
git push origin main
```

Vercel auto-deploys on push to `main`, so the push is the deploy.

## Expected conflicts

Two files, both small:

**`app/src/main/AndroidManifest.xml`** — keep the intent-filter for
`wearai-app.vercel.app` (the live host). Discard any filter for `wearai.app`
(it resolves but returns 404) and `app.wearai.com` (no DNS at all).

**`app/src/main/java/com/aistudio/fitmirror/qwertx/MainActivity.kt`** — their
side adds a deep-link handler reading `?s=<code>` into
`pending_referral_code`. It is purely additive (22 lines, no deletions), so
normally both sides can be kept. It implements a *different* flow from the link
feature: it opens the **app** from the link, whereas the referral link keeps the
buyer on the web page. They can coexist — `?s=` for app deeplinks, `?pk=` for
the web link.

## Environment variables required on Vercel

Without these, `/r` and `/api/claim-code` return 500 and log
`Service account object must contain a string "project_id" property`.

- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`

## Verifying after deploy

```bash
# Should return JSON, not 404
curl "https://wearai-app.vercel.app/r?pk=<a real pk_live_ key>&format=json"

# Should return 200 with a page
curl -I "https://wearai-app.vercel.app/r?pk=<a real pk_live_ key>"
```

A brand-new key is minted automatically the first time a seller opens their
dashboard, so sign in as the admin account, open the package, and the link card
should populate.

## Re-running the tests

```bash
node scripts/verify-link-endpoints.cjs      # expect 80/80
```

## Note on a pre-existing issue (not part of this work)

`https://wearai-app.vercel.app/.well-known/assetlinks.json` currently serves the
homepage HTML instead of the JSON. That breaks Android app-link auto-verification
for the `?s=` deeplink flow. It does not affect the referral link, which
deliberately keeps the buyer on the web page.
