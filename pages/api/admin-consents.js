const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

/**
 * The evidence list: who accepted the try-on terms, with what address, when.
 *
 * Admin only -- the allowlist is admins/{uid}, the same one /api/whoami reads.
 * The list is read straight from the consents collection, newest first.
 *
 * Each row is tagged with a role so the dashboard can show sellers and buyers
 * apart:
 *   seller -- the account owns a sellers/{uid} document (bought a package)
 *   buyer  -- came through a referral link: the email sits in some seller's
 *             customers/{email} subcollection, or the uid has a buyers/{uid}
 *             document (saved body measurements)
 *   other  -- neither
 *
 * The admin sees the full address; it is not masked here because this endpoint
 * already refuses anyone who is not on the admins list.
 *
 * Response { success, count, items: [{ email, uid, role, version, acceptedAt, ip }] }
 */

async function loadRoles(db) {
    const [sellersSnap, buyersSnap] = await Promise.all([
        db.collection('sellers').get(),
        db.collection('buyers').get()
    ]);

    const sellerUids = new Set(sellersSnap.docs.map((d) => d.id));
    const buyerUids = new Set(buyersSnap.docs.map((d) => d.id));
    const buyerEmails = new Set();

    // A buyer who signed up through a referral link is recorded as a customer
    // under the seller who owns that link.
    await Promise.all(sellersSnap.docs.map(async (seller) => {
        try {
            const customers = await seller.ref.collection('customers').get();
            customers.docs.forEach((c) => buyerEmails.add(String(c.id || '').toLowerCase()));
        } catch (e) {
            // A seller with no customers subcollection is not an error.
        }
    }));

    return { sellerUids, buyerUids, buyerEmails };
}

function roleOf(consent, roles) {
    const email = String(consent.email || '').trim().toLowerCase();
    if (roles.sellerUids.has(consent.uid)) return 'seller';
    if (roles.buyerUids.has(consent.uid) || (email && roles.buyerEmails.has(email))) return 'buyer';
    return 'other';
}

module.exports = async (req, res) => {
    if (req.method !== 'GET') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        const user = await verifyFirebaseRequest(req);

        const isAdmin = await require('../../lib/admin').isAdminUser(user);
        if (!isAdmin) {
            return res.status(403).json({ success: false, error: 'Admins only.' });
        }

        const db = admin.firestore();
        const [snap, roles] = await Promise.all([
            db.collection('consents').orderBy('acceptedAt', 'desc').limit(500).get(),
            loadRoles(db)
        ]);

        const items = snap.docs.map((doc) => {
            const v = doc.data() || {};
            return {
                email: v.email || '',
                uid: v.uid || '',
                role: roleOf(v, roles),
                version: v.version || '',
                acceptedAt: v.acceptedAt && v.acceptedAt.toDate ? v.acceptedAt.toDate().toISOString() : null,
                ip: v.ip || ''
            };
        });

        return res.status(200).json({ success: true, count: items.length, items });
    } catch (error) {
        const status = error?.statusCode || (error?.message?.toLowerCase().includes('token') ? 401 : 500);
        console.error('admin-consents failed:', error.message);
        return res.status(status).json({
            success: false,
            error: status === 401 ? 'Please sign in again.' : 'Could not load acceptances.'
        });
    }
};
