const admin = require('firebase-admin');

/**
 * Buyer renewal pack: $7 buys ONE fresh code and 10 more try-ons.
 *
 * A buyer who has spent the 10 free tries from their seller's code should not
 * be shown the seller's business packs. Instead they buy this single pack; the
 * app mints a brand-new code in `buyer_codes/{code}` (never a seller's code,
 * never the code they already used) and adds 10 uses to `users/{uid}`.
 *
 * Settlement is idempotent through orders/{id}.credited, so the IPN webhook and
 * the polling endpoint can race without double-crediting.
 */

const BUYER_PACK_ID = 'buyer_code_7';
const BUYER_PACK_PRICE = 7;
const BUYER_CODE_USES = 10;

// Same alphabet as generate-code / link-pool: no 0/O or 1/I.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function isBuyerPack(packId) {
    return String(packId || '') === BUYER_PACK_ID;
}

function makeCode() {
    let code = '';
    for (let i = 0; i < 8; i++) {
        code += CODE_ALPHABET.charAt(Math.floor(Math.random() * CODE_ALPHABET.length));
    }
    return code;
}

async function settleBuyerOrder(db, orderRef, order, paymentStatus) {
    const uid = order.uid;
    if (!uid) return { status: paymentStatus, credited: false, code: null };

    let code = order.buyerCode || null;

    const fresh = await db.runTransaction(async (tx) => {
        const snap = await tx.get(orderRef);
        const current = snap.data() || {};
        if (current.credited === true) {
            code = current.buyerCode || code;
            return false;
        }

        if (!code) {
            for (let attempt = 0; attempt < 30 && !code; attempt++) {
                const guess = makeCode();
                const [a, b, c] = await Promise.all([
                    tx.get(db.collection('referral_codes').doc(guess)),
                    tx.get(db.collection('codes').doc(guess)),
                    tx.get(db.collection('buyer_codes').doc(guess))
                ]);
                if (!a.exists && !b.exists && !c.exists) code = guess;
            }
            if (!code) throw new Error('Could not mint a buyer code');
        }

        tx.set(orderRef, { credited: true, status: paymentStatus, buyerCode: code }, { merge: true });
        tx.set(db.collection('buyer_codes').doc(code), {
            code,
            uid,
            orderId: order.orderId || null,
            source: BUYER_PACK_ID,
            createdAt: Date.now()
        }, { merge: true });
        tx.set(db.collection('users').doc(uid), {
            freeUsesRemaining: admin.firestore.FieldValue.increment(BUYER_CODE_USES),
            lastBuyerCode: code
        }, { merge: true });
        return true;
    });

    return { status: paymentStatus, credited: fresh, code };
}

module.exports = { BUYER_PACK_ID, BUYER_PACK_PRICE, BUYER_CODE_USES, isBuyerPack, makeCode, settleBuyerOrder };
