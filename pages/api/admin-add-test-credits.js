/* eslint-disable @typescript-eslint/no-require-imports */
const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

const ADMIN_UIDS = new Set(['ht8FbhIzfhRPundRO9PeSU3xL0Y2']);
const ADMIN_EMAILS = new Set(['hastamesy@gmail.com']);
const PACK_CREDITS = {
    pack_1: 20,
    pack_2: 40,
    pack_3: 70,
    pack_4: 120,
    bulk_300: 500,
    bulk_500: 1000,
    bulk_700: 1600,
    bulk_1000: 3000,
    bulk_1500: 5000,
    bulk_3000: 15000
};

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const user = await verifyFirebaseRequest(req);
        const email = (user.email || '').toLowerCase();
        if (!ADMIN_UIDS.has(user.uid) && !ADMIN_EMAILS.has(email)) {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const requestedPack = String(req.body?.pack_id || '').trim();
        const creditsToAdd = PACK_CREDITS[requestedPack];
        if (!creditsToAdd) return res.status(400).json({ error: 'Invalid pack' });

        const sellerRef = admin.firestore().collection('sellers').doc(user.uid);
        const credits = await admin.firestore().runTransaction(async (transaction) => {
            const snapshot = await transaction.get(sellerRef);
            const currentCredits = Number(snapshot.data()?.credits || 0);
            const updatedCredits = Number.isFinite(currentCredits) ? currentCredits + creditsToAdd : creditsToAdd;
            transaction.set(sellerRef, {
                uid: user.uid,
                email,
                credits: updatedCredits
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
