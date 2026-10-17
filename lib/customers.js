const admin = require('firebase-admin');

/**
 * The seller's customer list.
 *
 * A customer is anyone who signed in through the seller's referral link and was
 * issued a code. Before this existed, claiming a code only wrote a row under
 * `link_pool/{pk}/claims/{email}` -- a document nothing else could read -- so
 * the seller had no audience and the campaign screen had nobody to send to.
 *
 * Stored as a subcollection of the seller (`sellers/{uid}/customers/{email}`)
 * rather than a top-level table because the seller document is already the
 * Firestore anchor for credits, codes and the public key. One document per
 * address, keyed by the address itself, which makes the write idempotent: a
 * buyer who reloads the link updates their record instead of creating a second
 * one.
 */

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

function firestore() {
    ensureApp();
    return admin.firestore();
}

const customersRef = (sellerUid) =>
    firestore().collection('sellers').doc(sellerUid).collection('customers');

/**
 * Records that `email` is a customer of this seller.
 *
 * Called from the claim path, so it must never be able to fail the claim: the
 * buyer's code is the thing they came for. Callers are expected to catch.
 *
 * `firstClaimedAt` is only written on insert -- it is the date the customer
 * joined, and a reload must not move it forward. `claimCount` only increments
 * when this is a genuinely new claim, so a double tap does not inflate it.
 *
 * @param {object}  args
 * @param {string}  args.sellerUid  Firestore id of the seller document.
 * @param {string}  args.publicKey  The link the buyer came through.
 * @param {string}  args.email      Buyer address, already lower-cased.
 * @param {string}  [args.code]     The code they were handed.
 * @param {boolean} [args.isNewClaim] False when the buyer already had a code.
 */
async function recordCustomer({ sellerUid, publicKey, email, code, isNewClaim = true }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!sellerUid || !cleanEmail) return { recorded: false };

    const ref = customersRef(sellerUid).doc(cleanEmail);
    const now = Date.now();

    return firestore().runTransaction(async (tx) => {
        const snap = await tx.get(ref);

        if (snap.exists) {
            const existing = snap.data() || {};
            const patch = {
                lastClaimedAt: now,
                publicKey,
                // Never silently re-subscribe someone who unsubscribed.
                unsubscribed: existing.unsubscribed === true
            };
            if (code) patch.code = code;
            if (isNewClaim) patch.claimCount = Number(existing.claimCount || 0) + 1;
            tx.set(ref, patch, { merge: true });
            return { recorded: true, created: false };
        }

        tx.set(ref, {
            email: cleanEmail,
            sellerUid,
            publicKey,
            code: code || null,
            claimCount: isNewClaim ? 1 : 0,
            firstClaimedAt: now,
            lastClaimedAt: now,
            source: 'link',
            consentEmail: true,
            unsubscribed: false
        });
        return { recorded: true, created: true };
    });
}

/**
 * Every customer of this seller who has not unsubscribed.
 *
 * Ordered newest-first so the dashboard shows the most recent sign-ups at the
 * top. A single-field orderBy needs no composite index.
 */
async function listCustomers(sellerUid, limit = 5000) {
    if (!sellerUid) return [];
    const snap = await customersRef(sellerUid)
        .orderBy('lastClaimedAt', 'desc')
        .limit(limit)
        .get();

    return snap.docs
        .map((doc) => ({ id: doc.id, ...(doc.data() || {}) }))
        .filter((customer) => customer.unsubscribed !== true && customer.email);
}

async function countCustomers(sellerUid) {
    if (!sellerUid) return 0;
    const snap = await customersRef(sellerUid).count().get();
    return snap.data().count;
}

module.exports = { recordCustomer, listCustomers, countCustomers };
