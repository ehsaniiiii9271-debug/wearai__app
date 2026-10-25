const { admin } = require('../../lib/supabase');

/**
 * TEMPORARY. Reproduces the admin purchase path inside Vercel, because this
 * machine cannot reach firestore.googleapis.com directly. Delete after use.
 *
 * POST /api/_probe?uid=<uid>&token=<idToken>&pack=bulk_300
 */
module.exports = async (req, res) => {
    if (req.headers['x-probe'] !== 'wearai-probe-4f19') return res.status(404).json({ error: 'Not found' });

    const uid = String(req.query.uid || '');
    const token = String(req.query.token || '');
    const pack = String(req.query.pack || 'bulk_300');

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

        const db = admin.firestore();
        await db.collection('admins').doc(uid).set({ uid, note: 'probe' }, { merge: true });
        await db.collection('sellers').doc(uid).set({ uid, credits: 0 }, { merge: true });

        const before = (await db.collection('sellers').doc(uid).get()).data()?.credits ?? null;

        const origin = `https://${req.headers.host}`;
        const call = await fetch(`${origin}/api/admin-add-test-credits`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ pack_id: pack })
        });
        const body = await call.text();

        const after = (await db.collection('sellers').doc(uid).get()).data()?.credits ?? null;

        return res.status(200).json({
            pack,
            endpointStatus: call.status,
            endpointBody: body.slice(0, 200),
            creditsBefore: before,
            creditsAfter: after
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
};
