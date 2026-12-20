const admin = require('firebase-admin');

/**
 * Auto-refill for the seller's dashboard code list.
 *
 * The slider goes up to 5,000,000 credits, but generate-code mints at most 100
 * codes per request (Firestore allows 500 writes per transaction and each code
 * is two writes). Without this, a seller with a large balance would have to
 * press "GENERATE 100 CODES" fifty thousand times.
 *
 * Instead, whenever a redemption leaves the seller with REFILL_AT unused codes
 * or fewer, the next batch of REFILL_BATCH is minted automatically out of the
 * remaining credits -- and the same happens again each time the count drops,
 * until the balance is used up.
 *
 * Called from redeem-code after a successful redemption. Never throws: a
 * refill hiccup must not fail the buyer's redemption.
 */

const REFILL_AT = 10;
const REFILL_BATCH = 100;

// Same alphabet as generate-code / link-pool: no 0/O or 1/I.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode() {
    let code = '';
    for (let i = 0; i < 8; i++) {
        code += CODE_ALPHABET.charAt(Math.floor(Math.random() * CODE_ALPHABET.length));
    }
    return code;
}

async function countUnused(db, uid) {
    const snap = await db.collection('referral_codes')
        .where('creatorUid', '==', uid)
        .where('isUsed', '==', false)
        .count()
        .get();
    return Number(snap.data().count) || 0;
}

async function refillIfLow(uid) {
    if (!uid) return 0;
    const db = admin.firestore();

    const available = await countUnused(db, uid);
    if (available > REFILL_AT) return 0;

    const sellerRef = db.collection('sellers').doc(uid);

    return db.runTransaction(async (transaction) => {
        const sellerSnap = await transaction.get(sellerRef);
        const seller = sellerSnap.data() || {};
        const credits = Number(seller.credits || 0);
        if (!sellerSnap.exists || credits <= 0) return 0;

        const wanted = Math.min(REFILL_BATCH, credits);
        const chosen = [];
        for (let i = 0; i < wanted; i++) {
            let candidate = null;
            for (let attempt = 0; attempt < 30 && candidate === null; attempt++) {
                const guess = makeCode();
                if (chosen.includes(guess)) continue;
                const [refSnap, codeSnap] = await Promise.all([
                    transaction.get(db.collection('referral_codes').doc(guess)),
                    transaction.get(db.collection('codes').doc(guess))
                ]);
                if (!refSnap.exists && !codeSnap.exists) candidate = guess;
            }
            if (candidate === null) throw new Error('Could not create a unique batch of referral codes.');
            chosen.push(candidate);
        }

        const email = String(seller.email || '').toLowerCase();
        const createdAt = Date.now();
        for (const code of chosen) {
            transaction.set(db.collection('referral_codes').doc(code), {
                code,
                creatorUid: uid,
                creatorEmail: email,
                isUsed: false,
                usedByUid: null,
                usedByEmail: null,
                createdAt,
                source: 'auto-refill'
            });
            transaction.set(db.collection('codes').doc(code), {
                code,
                creatorUid: uid,
                creatorEmail: email,
                isUsed: false,
                usedByUid: null,
                usedByEmail: null,
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            });
        }

        transaction.update(sellerRef, { credits: credits - chosen.length });
        return chosen.length;
    });
}

module.exports = { refillIfLow, countUnused, REFILL_AT, REFILL_BATCH };
