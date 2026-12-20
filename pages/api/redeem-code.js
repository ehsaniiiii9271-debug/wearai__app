const admin = require('firebase-admin');
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n")
        })
    });
}

const { refillIfLow } = require('../../lib/code-refill');

const FREE_USES_PER_CODE = 10;

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    try {
        const body = req.body || {};
        const code = (body.code || "").trim().toUpperCase();
        const buyerUid = body.buyerUid;
        if (!code || !buyerUid) return res.status(400).json({ error: 'code and buyerUid are required' });

        const db = admin.firestore();
        const refRef = db.collection('referral_codes').doc(code);
        const codesRef = db.collection('codes').doc(code);
        const buyerRef = db.collection('users').doc(buyerUid);

        let sellerUid = null;

        await db.runTransaction(async (tx) => {
            const snap = await tx.get(refRef);
            const codesSnap = await tx.get(codesRef);
            const buyerSnap = await tx.get(buyerRef);

            if (!snap.exists) throw new Error('INVALID_CODE');
            const data = snap.data();
            if (data.isUsed === true) throw new Error('ALREADY_USED');
            if (data.creatorUid === buyerUid) throw new Error('OWN_CODE');

            // Who redeemed it. The seller's code list shows this back to them in
            // masked form, so it has to be recorded at the moment of redemption --
            // `usedByUid` alone is a uid the seller cannot read anything from.
            // The account document is the source of truth; the body is only a
            // fallback for a client that has not written an email yet.
            const buyerEmail = String(
                buyerSnap.data()?.email || body.buyerEmail || ''
            ).trim().toLowerCase();

            tx.update(refRef, { isUsed: true, usedByUid: buyerUid, usedByEmail: buyerEmail || null });
            if (codesSnap.exists) tx.update(codesRef, { isUsed: true, usedByUid: buyerUid, usedByEmail: buyerEmail || null });
            sellerUid = data.creatorUid;
            tx.set(buyerRef, {
                freeUsesRemaining: admin.firestore.FieldValue.increment(FREE_USES_PER_CODE),
                seller_id: data.creatorUid
            }, { merge: true });
        });

        // Keep the seller's list stocked: when a handful of unused codes are
        // left, mint the next batch out of their remaining credits. Never fails
        // the redemption.
        if (sellerUid) {
            try {
                const minted = await refillIfLow(sellerUid);
                if (minted) console.log('redeem-code: auto-refilled', minted, 'codes for', sellerUid);
            } catch (refillError) {
                console.error('redeem-code: auto refill failed:', refillError.message);
            }
        }

        const buyerAfter = await db.collection('users').doc(buyerUid).get();
        const freeUsesRemaining = buyerAfter.exists ? (buyerAfter.data().freeUsesRemaining || 0) : 0;

        return res.status(200).json({ success: true, freeUsesAdded: FREE_USES_PER_CODE, freeUsesRemaining: freeUsesRemaining });
    } catch (error) {
        const map = {
            INVALID_CODE: 'Invalid referral code.',
            ALREADY_USED: 'This referral code has already been used.',
            OWN_CODE: 'You cannot use your own referral code.'
        };
        if (map[error.message]) return res.status(200).json({ success: false, error: map[error.message] });
        console.error('redeem-code error:', error.message);
        return res.status(500).json({ error: error.message });
    }
};
