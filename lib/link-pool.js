const crypto = require('crypto');
const admin = require('firebase-admin');

// Initialise on first use rather than at import time, matching lib/supabase.js.
// Eager init here would make the whole function fail to load (and return a 500
// for every request) whenever the Firebase env vars are missing, which also
// makes the module impossible to import from a plain `node -e` sanity check.
function ensureApp() {
    if (admin.apps.length) return;
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n')
        })
    });
}

// ---------------------------------------------------------------------------
// The seller's public referral link, backed by the same Firestore pool the rest
// of the app already uses.
//
// Why Firestore and not Postgres: the buyer redeems the code they are handed
// inside the Android app, and that path (`api/redeem-code.js`) reads
// `referral_codes/{code}` from Firestore. A code minted anywhere else simply
// cannot be redeemed. Seller credits (`sellers/{uid}.credits`) and the seller's
// "Generated Codes" list (`api/list-codes.js`) live there too, so the link has to
// mint into that same pool or it would be handing out dead codes.
//
// The link deliberately does not expose the seller's whole balance: it holds a
// small open batch (BATCH_SIZE) at a time, so a script cannot walk the link and
// burn everything the seller paid for.
// ---------------------------------------------------------------------------

const BATCH_SIZE = 10;

// Top the batch back up once it thins out to this many codes. The brief was
// "recharge when it reaches one", so the batch visibly drains 10 -> 9 -> ... -> 1
// and only then refills.
const REFILL_AT = 1;

// No 0/O or 1/I: a code is read off a screen and typed into the app, and those
// pairs are indistinguishable in most fonts. A buyer who typed O for 0 got
// "invalid code" and had no way to tell what went wrong.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function firestore() {
    ensureApp();
    return admin.firestore();
}

function makeCode() {
    let code = '';
    for (let i = 0; i < 8; i++) {
        code += CODE_ALPHABET.charAt(Math.floor(Math.random() * CODE_ALPHABET.length));
    }
    return code;
}

const poolRef = (publicKey) => firestore().collection('link_pool').doc(publicKey);
const sellerRef = (uid) => firestore().collection('sellers').doc(uid);
const codeRef = (code) => firestore().collection('codes').doc(code);
const referralRef = (code) => firestore().collection('referral_codes').doc(code);

/**
 * Resolves a pk_live_ key to its seller. Single-field equality, so this needs no
 * composite index.
 */
async function findSellerByPublicKey(publicKey) {
    const snap = await firestore()
        .collection('sellers')
        .where('public_key', '==', publicKey)
        .limit(1)
        .get();
    if (snap.empty) return null;
    const doc = snap.docs[0];
    const data = doc.data() || {};
    return {
        uid: doc.id,
        email: (data.email || '').toLowerCase(),
        name: data.name || '',
        credits: Number(data.credits || 0),
        totalCredits: Number(data.totalCredits || 0)
    };
}

function displayName(seller) {
    if (!seller) return '';
    if (seller.name && String(seller.name).trim()) return String(seller.name).trim();
    return seller.email ? seller.email.split('@')[0] : '';
}

/**
 * Creates the seller record if it is missing and pins their public key.
 *
 * This replaces the old Supabase `provision_seller_purchase` RPC. That RPC no
 * longer exists (the migration was reverted), so the app's call to
 * /api/seller-provision was failing with a 500 and the dashboard never received
 * a key -- which is why the link card stayed empty.
 *
 * Credit granting is deliberately NOT done here. Buying a pack is handled by the
 * payment path, and the admin/test top-up path writes credits itself; having
 * provisioning also add credits would double-count them.
 *
 * An already-registered seller keeps their existing key: rotating it would break
 * every link they have already published.
 *
 * @returns {{uid: string, publicKey: string, credits: number, created: boolean}}
 */
async function provisionSeller({ uid, email, name, publicKey }) {
    const ref = sellerRef(uid);

    return firestore().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const data = snap.exists ? (snap.data() || {}) : {};
        const existingKey = typeof data.public_key === 'string' ? data.public_key.trim() : '';
        const effectiveKey = existingKey || publicKey;
        const created = !snap.exists;

        const normalisedEmail = String(email || '').toLowerCase();

        tx.set(ref, {
            uid,
            email: normalisedEmail,
            name: (name && String(name).trim()) || normalisedEmail.split('@')[0] || normalisedEmail,
            public_key: effectiveKey,
            // Only seed credits on first insert; never reset an existing balance.
            ...(created ? { credits: 0 } : {}),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        return {
            uid,
            publicKey: effectiveKey,
            credits: Number(data.credits || 0),
            created
        };
    });
}

async function readPool(publicKey) {
    const snap = await poolRef(publicKey).get();
    const data = snap.exists ? snap.data() : {};
    const open = Array.isArray(data.open) ? data.open.filter((c) => typeof c === 'string' && c) : [];
    return { open };
}

/**
 * Mints codes into the link's open batch until it holds `target` of them, paying
 * for each one out of the seller's credits.
 *
 * Runs as a transaction so two buyers arriving at once cannot overspend the
 * seller: whichever transaction loses the race is retried and re-reads the
 * reduced credit balance. Returns how many were actually minted (0 when the
 * balance is exhausted).
 *
 * Each code is written to BOTH `codes/{code}` and `referral_codes/{code}`,
 * mirroring api/generate-code.js. `codes` is what redemption reads; the
 * `referral_codes` mirror is what the seller's Generated Codes list shows.
 */
async function mintIntoPool({ publicKey, uid, email, target = BATCH_SIZE }) {
    if (!publicKey || !uid || target < 1) return 0;

    return firestore().runTransaction(async (tx) => {
        const pRef = poolRef(publicKey);
        const sRef = sellerRef(uid);

        // Firestore transactions require every read before the first write.
        const poolSnap = await tx.get(pRef);
        const sellerSnap = await tx.get(sRef);

        const open = Array.isArray(poolSnap.data()?.open) ? poolSnap.data().open : [];
        const credits = Number(sellerSnap.data()?.credits || 0);

        const wanted = Math.max(0, target - open.length);
        const toMint = Math.min(wanted, credits);
        if (toMint <= 0) return 0;

        const chosen = [];
        for (let i = 0; i < toMint; i++) {
            let candidate = null;
            for (let attempt = 0; attempt < 12 && candidate === null; attempt++) {
                const guess = makeCode();
                if (chosen.includes(guess)) continue;
                const clash = await tx.get(codeRef(guess));
                if (!clash.exists) candidate = guess;
            }
            if (candidate === null) throw new Error('CODE_GENERATION_FAILED');
            chosen.push(candidate);
        }

        // referral_codes.createdAt must stay a plain number: list-codes.js sorts
        // on it numerically and the Android DTO expects a Long.
        const createdAt = Date.now();

        for (const code of chosen) {
            tx.set(codeRef(code), {
                code,
                creatorUid: uid,
                creatorEmail: email,
                isUsed: false,
                usedByUid: null,
                source: 'link',
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            });
            tx.set(referralRef(code), {
                code,
                creatorUid: uid,
                isUsed: false,
                usedByUid: null,
                source: 'link',
                createdAt
            });
        }

        tx.set(sRef, { credits: admin.firestore.FieldValue.increment(-toMint) }, { merge: true });
        tx.set(pRef, {
            publicKey,
            sellerUid: uid,
            open: admin.firestore.FieldValue.arrayUnion(...chosen),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        return toMint;
    });
}

/**
 * Hands one code to a buyer email.
 *
 * Idempotent: a second call with the same email returns the code already on
 * record rather than spending another one, which is what makes "one code per
 * email" hold through a page reload or a double tap. Redeeming the code in the
 * app does NOT entitle the address to a fresh one -- see the guard below.
 *
 * The code is NOT marked used here. The buyer still has to open the app and
 * redeem it, and redeem-code.js rejects anything already flagged used -- marking
 * it now would hand the buyer a code they could never activate. Taking it out of
 * `open` is what stops it going to anyone else.
 */
async function claimFromPool({ publicKey, email }) {
    const pRef = poolRef(publicKey);
    const claimRef = pRef.collection('claims').doc(email);

    return firestore().runTransaction(async (tx) => {
        const claimSnap = await tx.get(claimRef);

        // ONE CODE PER EMAIL, for the life of the link.
        //
        // The claim record is the ledger, so its mere existence means this
        // address has already been served. The previous version only returned
        // the stored code while it was still unused and silently minted a
        // replacement once the buyer redeemed it -- so the same address could
        // come back to the link again and again and spend one of the seller's
        // paid credits each time. That is the "a new code every time" bug.
        //
        // A missing `codes/{code}` doc counts as spent: the code cannot be
        // redeemed without it, and minting another would reopen the same drain.
        if (claimSnap.exists) {
            const existingCode = claimSnap.data()?.code;
            if (existingCode) {
                const codeSnap = await tx.get(codeRef(existingCode));
                const used = !codeSnap.exists || codeSnap.data()?.isUsed === true;
                return { code: existingCode, alreadyClaimed: true, alreadyUsed: used };
            }
            // A claim record with no code in it is corrupt rather than a real
            // claim. Fall through and issue one so the buyer is not stuck
            // forever on a half-written document.
        }

        const poolSnap = await tx.get(pRef);
        const open = Array.isArray(poolSnap.data()?.open) ? poolSnap.data().open : [];
        if (open.length === 0) throw new Error('NO_CODES_AVAILABLE');

        const code = open[0];

        tx.set(claimRef, {
            code,
            email,
            claimedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        tx.set(pRef, { open: admin.firestore.FieldValue.arrayRemove(code) }, { merge: true });

        return { code, alreadyClaimed: false, alreadyUsed: false };
    });
}

// ---------------------------------------------------------------------------
// Confirming the buyer's email
//
// The link used to hand a code to anyone who typed an address, so a made-up
// email still cost the seller a credit. A code is now only issued against proof
// that the caller reads that inbox.
//
// The proof is a single-use token: the server mails a link containing it, and
// the page trades it for a code. Keeping the token here (rather than trusting
// anything the browser says) is what makes it worth something.
// ---------------------------------------------------------------------------

const VERIFY_TTL_MS = 30 * 60 * 1000;

// Don't let one address be used to flood an inbox, and don't let one link be
// walked to burn the seller's balance: each address gets a small number of
// confirmation mails per hour, with a cooldown between them.
const VERIFY_RESEND_COOLDOWN_MS = 60 * 1000;
const VERIFY_MAX_PER_HOUR = 5;

function makeToken() {
    return crypto.randomBytes(24).toString('hex');
}

/**
 * Creates a single-use confirmation token for `email`, or throws RATE_LIMITED
 * (with `retryAfterSeconds`) when that address has asked too often.
 *
 * The counter and the token are written in one transaction so two requests
 * arriving together cannot both slip past the cap.
 */
async function createVerificationToken({ publicKey, email }) {
    const pRef = poolRef(publicKey);
    const sendRef = pRef.collection('verify_sends').doc(email);
    const token = makeToken();
    const tokenRef = pRef.collection('verifications').doc(token);
    const now = Date.now();

    await firestore().runTransaction(async (tx) => {
        const sendSnap = await tx.get(sendRef);
        const data = sendSnap.exists ? (sendSnap.data() || {}) : {};
        const windowStart = Number(data.windowStart || 0);
        const count = Number(data.count || 0);
        const lastSentAt = Number(data.lastSentAt || 0);

        if (now - lastSentAt < VERIFY_RESEND_COOLDOWN_MS) {
            const error = new Error('RATE_LIMITED');
            error.retryAfterSeconds = Math.ceil((VERIFY_RESEND_COOLDOWN_MS - (now - lastSentAt)) / 1000);
            throw error;
        }

        const withinWindow = now - windowStart < 60 * 60 * 1000;
        const usedInWindow = withinWindow ? count : 0;
        if (usedInWindow >= VERIFY_MAX_PER_HOUR) {
            const error = new Error('RATE_LIMITED');
            error.retryAfterSeconds = Math.ceil((windowStart + 60 * 60 * 1000 - now) / 1000);
            throw error;
        }

        tx.set(tokenRef, { email, expiresAt: now + VERIFY_TTL_MS, usedAt: null, createdAt: now });
        tx.set(sendRef, {
            email,
            windowStart: withinWindow ? windowStart : now,
            count: usedInWindow + 1,
            lastSentAt: now
        }, { merge: true });
    });

    return { token, expiresAt: now + VERIFY_TTL_MS };
}

/**
 * Trades a confirmation token for the address it was issued to.
 *
 * Single use: the token is stamped the moment it is accepted, so replaying the
 * same link cannot hand out a second code.
 *
 * The address is checked INSIDE the transaction and before the stamp. Burning
 * the token first would let a request for some other address destroy a link the
 * real buyer is still holding.
 */
async function consumeVerificationToken({ publicKey, token, email }) {
    const tokenRef = poolRef(publicKey).collection('verifications').doc(String(token || ''));
    const claimed = String(email || '').toLowerCase();

    return firestore().runTransaction(async (tx) => {
        const snap = await tx.get(tokenRef);
        if (!snap.exists) throw new Error('INVALID_TOKEN');
        const data = snap.data() || {};
        if (data.usedAt) throw new Error('INVALID_TOKEN');
        if (Number(data.expiresAt || 0) < Date.now()) throw new Error('EXPIRED_TOKEN');
        if (String(data.email || '').toLowerCase() !== claimed) throw new Error('EMAIL_MISMATCH');
        tx.set(tokenRef, { usedAt: Date.now() }, { merge: true });
        return { email: claimed };
    });
}

/**
 * Whether a code has already been redeemed in the app.
 *
 * The link hands the same code back to a returning buyer (claiming is
 * idempotent), which is right while the code is unused and useless once it has
 * been spent -- the buyer would see a code that the app refuses.
 */
async function isCodeUsed(code) {
    if (!code) return false;
    const snap = await codeRef(code).get();
    return snap.exists ? snap.data()?.isUsed === true : false;
}

module.exports = {
    BATCH_SIZE,
    REFILL_AT,
    VERIFY_TTL_MS,
    findSellerByPublicKey,
    displayName,
    provisionSeller,
    readPool,
    mintIntoPool,
    claimFromPool,
    createVerificationToken,
    consumeVerificationToken,
    isCodeUsed
};
