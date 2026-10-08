const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

module.exports = async (req, res) => {
    if (req.method !== 'GET') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        const user = await verifyFirebaseRequest(req);
        const requestedUid = String(req.query.uid || '');
        if (!requestedUid || requestedUid !== user.uid) {
            return res.status(403).json({ success: false, error: 'You can only view your own referral codes.' });
        }

        const snapshot = await admin.firestore().collection('referral_codes')
            .where('creatorUid', '==', user.uid)
            .get();

        const codes = snapshot.docs.map((doc) => doc.data())
            .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));

        return res.status(200).json({ success: true, codes });
    } catch (error) {
        const statusCode = error.message?.toLowerCase().includes('token') || error.message?.toLowerCase().includes('firebase')
            ? 401
            : 500;
        console.error('list-codes error:', error.message);
        return res.status(statusCode).json({
            success: false,
            error: statusCode === 401 ? 'Authentication failed.' : 'Could not load referral codes.'
        });
    }
};