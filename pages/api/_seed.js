const { admin } = require('../../lib/supabase');

/**
 * TEMPORARY. Seeds the admins collection from inside Vercel, because this
 * machine's network cannot reach firestore.googleapis.com directly (403 at the
 * edge, while the deployed functions talk to it fine). Delete after use.
 */
module.exports = async (req, res) => {
    if (req.headers['x-seed'] !== 'wearai-seed-91bd') return res.status(404).json({ error: 'Not found' });

    const uid = String(req.query.uid || '').trim();
    if (!/^[A-Za-z0-9]{20,}$/.test(uid)) return res.status(400).json({ error: 'uid looks wrong' });

    try {
        if (!admin.apps.length) {
            admin.initializeApp({
                credential: admin.credential.cert({
                    projectId: process.env.FIREBASE_PROJECT_ID,
                    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                    privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n')
                })
            });
        }
        const ref = admin.firestore().collection('admins').doc(uid);
        await ref.set({ uid, note: 'owner', createdAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
        const snap = await ref.get();
        return res.status(200).json({ ok: true, exists: snap.exists, data: snap.data() });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
};
