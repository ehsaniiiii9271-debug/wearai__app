const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

/**
 * Records that a signed-in user accepted the try-on terms.
 *
 * localStorage alone is not evidence: it lives on the user's own device, they
 * can clear it, and the owner cannot see it. This writes the acceptance to
 * Firestore, server-side, with a server timestamp -- that is the record.
 *
 * One document per user per terms version, so re-accepting after the text
 * changes produces a new document rather than overwriting the old one.
 *
 * Collection: consents/{uid}_{version}
 *   uid, email, version, acceptedAt, userAgent, ip
 *
 * The client never decides whether it accepted -- it sends a request, the
 * server stamps the time.
 */

// Bump this when the terms text changes, so old acceptances stay attached to
// the wording the user actually read.
const CURRENT_VERSION = '2026-12-14';

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        const user = await verifyFirebaseRequest(req);
        const uid = user.uid;

        const body = req.body || {};
        const version = String(body.version || CURRENT_VERSION).slice(0, 40);
        if (body.accepted !== true) {
            return res.status(400).json({ success: false, error: 'Consent was not given.' });
        }

        const ip = String(
            req.headers['x-forwarded-for'] ||
            req.headers['x-real-ip'] ||
            (req.socket && req.socket.remoteAddress) ||
            ''
        ).split(',')[0].trim();

        const record = {
            uid,
            email: user.email || '',
            version,
            accepted: true,
            acceptedAt: admin.firestore.FieldValue.serverTimestamp(),
            userAgent: String(req.headers['user-agent'] || '').slice(0, 400),
            ip
        };

        await admin.firestore().collection('consents').doc(uid + '_' + version).set(record, { merge: true });

        return res.status(200).json({ success: true, version });
    } catch (error) {
        const status = error?.statusCode || (error?.message?.toLowerCase().includes('token') ? 401 : 500);
        console.error('consent failed:', error.message);
        return res.status(status).json({
            success: false,
            error: status === 401 ? 'Please sign in again.' : 'Could not record your acceptance.'
        });
    }
};
