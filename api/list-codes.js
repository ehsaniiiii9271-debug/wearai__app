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

module.exports = async (req, res) => {
    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }
    try {
        const uid = req.query.uid;
        if (!uid) return res.status(400).json({ error: 'uid is required' });

        const snap = await admin.firestore().collection('referral_codes')
            .where('creatorUid', '==', uid)
            .get();

        const codes = snap.docs.map(d => d.data())
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        return res.status(200).json({ success: true, codes: codes });
    } catch (error) {
        console.error('list-codes error:', error.message);
        return res.status(500).json({ error: error.message });
    }
};
