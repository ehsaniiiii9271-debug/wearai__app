const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

/**
 * The evidence list: who accepted the try-on terms, with what address, when.
 *
 * Admin only -- the allowlist is admins/{uid}, the same one /api/whoami reads.
 * The list is read straight from the consents collection, newest first.
 *
 * Response { success, count, items: [{ email, uid, version, acceptedAt, ip }] }
 */
module.exports = async (req, res) => {
    if (req.method !== 'GET') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        const user = await verifyFirebaseRequest(req);

        const adminDoc = await admin.firestore().collection('admins').doc(user.uid).get();
        if (!adminDoc.exists) {
            return res.status(403).json({ success: false, error: 'Admins only.' });
        }

        const snap = await admin.firestore()
            .collection('consents')
            .orderBy('acceptedAt', 'desc')
            .limit(500)
            .get();

        const items = snap.docs.map((doc) => {
            const v = doc.data() || {};
            return {
                email: v.email || '',
                uid: v.uid || '',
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
