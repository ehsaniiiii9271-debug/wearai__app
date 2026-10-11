<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/dfaeb2e3-3061-41ff-8673-0b960df5203f

## Run Locally

**Prerequisites:**  [Android Studio](https://developer.android.com/studio)


1. Open Android Studio
2. Select **Open** and choose the directory containing this project
3. Allow Android Studio to fix any incompatibilities as it imports the project.
4. Create a file named `.env` in the project directory and set `GEMINI_API_KEY` in that file to your Gemini API key (see `.env.example` for an example)
5. Remove this line from the app's `build.gradle.kts` file: `signingConfig = signingConfigs.getByName("debugConfig")`
6. Run the app on an emulator or physical device
7. If you have already published your app in AI Studio, please [request upload key reset](https://support.google.com/googleplay/android-developer/answer/9842756#zippy=%2Crequest-an-upload-key-reset) in Google Play Console.

## Seller Customers and Email Campaigns

The buyer relationship, code reservation, garment matching, and campaign endpoints use Supabase Postgres. Apply [`supabase/schema.sql`](supabase/schema.sql) to the Supabase project before deploying the Vercel API routes. The schema enables row-level security and keeps service-role access on the server.

Configure these Vercel environment variables for every deployment environment:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never add this key to the Android app)
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL` (a verified Resend sender)
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` for seller endpoint ID-token verification

## Seller referral links

Every seller gets one public link, built from the `pk_live_...` key that is minted for them on first sign-in (or at checkout):

```
https://wearai-app.vercel.app/r?pk=pk_live_xxxxxxxx
```

The seller drops that URL on their own site. A buyer opens it, types their email, and is handed one referral code on the spot — no app install and no redirect. The page is a single self-contained document and deliberately sends no `X-Frame-Options`, so it also works inside an `<iframe>` on the seller's page.

**Backed by Firestore, not Postgres, and that is deliberate.** The buyer redeems the code inside the Android app, and `api/redeem-code.js` reads `referral_codes/{code}` from Firestore. Seller credits (`sellers/{uid}.credits`) and the seller's Generated Codes list live there too, so a code minted anywhere else could never be redeemed. The link therefore mints into that same pool — codes are created on demand out of the seller's credit balance, exactly as the dashboard's GENERATE CODE button does.

Seller registration (`api/seller-provision.js`) is Firestore-backed for the same reason. It used to call the Supabase `provision_seller_purchase` RPC; when that migration was reverted the call started returning 500, the app's `SellerProvisioning.ensurePublicKey()` swallowed the failure and returned `null`, and the dashboard showed an empty link card no matter how many credits the seller had. Provisioning now writes `sellers/{uid}` directly, keeps an already-issued `public_key` (so published links never break), and never touches `credits` — the payment and admin top-up paths own the balance, and granting credits here would double-count them.

Rules (`lib/link-pool.js`, `api/r.js`, `api/claim-code.js`):

- **One code per email, per seller.** `claimFromPool` is idempotent, so a reload or a double-tap returns the same code instead of spending a second one. The same shopper can still claim from a different seller.
- **The link only holds a small open batch** (10) at a time, paid for out of the seller's credits, so a script cannot walk the link and drain the whole balance in one run.
- **The batch auto-recharges.** It drains 10 → 9 → … → 1 and is topped back up to 10 the moment it reaches one code.
- **Credits are spent atomically.** Minting runs in a Firestore transaction, so two buyers arriving together cannot overspend the seller.
- **A claimed code stays redeemable.** Claiming removes the code from the batch but does *not* mark it used — the buyer still has to redeem it in the app, and `redeem-code.js` rejects codes already flagged used. Marking it here would hand the buyer a code they could never activate.

`GET /r?pk=...&format=json` returns the link's state (`openCodes`, `totalRemaining`, `batchSize`); the Android dashboard uses it to show "9 of 10 codes ready on your link".

```
node scripts/verify-link-endpoints.cjs
```

Runs offline with no Firebase project and no dependencies: `firebase-admin` is swapped for an in-memory Firestore before `lib/link-pool.js` loads, so the real pool logic runs — batch bootstrap, drain-to-1, recharge, one-code-per-email, credit accounting, and the redeemability guarantee.

The app's older deep-link flow (`reserve_buyer_code` → `wearai://register?token=...`, 30-minute token) is still in place for buyers who install the app. Buyer email campaigns are sent only to records whose `consent_email` is true.
