/* eslint-disable @typescript-eslint/no-require-imports */
const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

// Who is an admin lives in Firestore (`admins/{uid}`), not here. A hardcoded
// email in the source is readable by anyone who decompiles the APK or opens
// DevTools, and it puts the owner's address in every copy of the app.
const PACK_CREDITS = {
    test_5: 5, // $5 Test Pack -- admin preview must grant the same 5 codes
    pack_1: 20,
    pack_2: 40,
    pack_3: 70,
    pack_4: 120,
    bulk_300: 300,
    bulk_500: 500,
    bulk_700: 700,
    bulk_1000: 1000,
    bulk_1500: 1500,
    bulk_3000: 3000
};

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const user = await verifyFirebaseRequest(req);
        const email = (user.email || '').toLowerCase();

        const isAdmin = await require('../../lib/admin').isAdminUser(user);
        if (!isAdmin) {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const requestedPack = String(req.body?.pack_id || '').trim();

        // Buyer renewal pack: mint a fresh buyer code + 10 try-ons for the admin
        // account, exactly like a paid order would (settleBuyerOrder).
        if (requestedPack === 'buyer_code_7') {
            const { settleBuyerOrder } = require('../../lib/buyer-code');
            const db = admin.firestore();
            const orderRef = db.collection('orders').doc('ADMIN_BUYER_' + Date.now());
            const settled = await settleBuyerOrder(db, orderRef, { uid: user.uid, orderId: orderRef.id }, 'finished');
            return res.status(200).json({ success: true, credits: 0, buyerCode: settled.code });
        }

        let creditsToAdd = PACK_CREDITS[requestedPack];

        // Custom amounts and the slider tiers are not fixed packs: codes are
        // one per dollar, so the amount the admin typed is the credit count.
        if (!creditsToAdd && (requestedPack === 'custom' || requestedPack.startsWith('slider_tier_'))) {
            const amount = Math.floor(Number(req.body?.amount));
            if (!Number.isFinite(amount) || amount < 1 || amount > 10000000) {
                return res.status(400).json({ error: 'Invalid amount' });
            }
            creditsToAdd = amount;
        }
        if (!creditsToAdd) return res.status(400).json({ error: 'Invalid pack' });

        const sellerRef = admin.firestore().collection('sellers').doc(user.uid);
        const credits = await admin.firestore().runTransaction(async (transaction) => {
            const snapshot = await transaction.get(sellerRef);
            const currentCredits = Number(snapshot.data()?.credits || 0);
            const updatedCredits = Number.isFinite(currentCredits) ? currentCredits + creditsToAdd : creditsToAdd;
            const currentTotal = Number(snapshot.data()?.totalCredits || 0);
            transaction.set(sellerRef, {
                uid: user.uid,
                email,
                credits: updatedCredits,
                totalCredits: (Number.isFinite(currentTotal) ? currentTotal : 0) + creditsToAdd
            }, { merge: true });
            return updatedCredits;
        });

        return res.status(200).json({ success: true, credits });
    } catch (error) {
        console.error('Admin test credits failed:', error.message);
        const status = error.message.includes('token') || error.message.includes('Firebase') ? 401 : 500;
        return res.status(status).json({ error: status === 401 ? 'Authentication failed' : 'Could not add test credits' });
    }
};
