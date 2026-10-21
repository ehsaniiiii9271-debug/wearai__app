const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

/**
 * TEMPORARY diagnostic. Delete after use.
 *
 * The dashboard started answering 401 to a freshly minted, valid ID token.
 * Every endpoint maps any error mentioning "Firebase" or "token" to 401, which
 * hides whether the credential is missing, malformed, or from another project.
 * This reports which of those it is, without ever echoing a secret.
 *
 * Requires the x-diag header, so it is not open to the public.
 */
const DIAG_TOKEN = 'wearai-diag-2f7c91';

module.exports = async (req, res) => {
    if (req.headers['x-diag'] !== DIAG_TOKEN) return res.status(404).json({ error: 'Not found' });

    const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
    const out = {
        env: {
            projectId: process.env.FIREBASE_PROJECT_ID || null,
            clientEmailDomain: (process.env.FIREBASE_CLIENT_EMAIL || '').split('@')[1] || null,
            privateKeyLength: privateKey.length,
            privateKeyHasHeader: privateKey.includes('BEGIN PRIVATE KEY'),
            privateKeyHasRealNewlines: privateKey.includes('\n'),
            adminApps: admin.apps.length
        },
        verify: null
    };

    try {
        const user = await verifyFirebaseRequest(req);
        out.verify = { ok: true, uid: user.uid, aud: user.aud || null };
    } catch (error) {
        out.verify = { ok: false, name: error.name, code: error.code || null, message: error.message };
    }

    return res.status(200).json(out);
};
