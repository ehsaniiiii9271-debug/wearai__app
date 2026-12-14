const crypto = require('crypto');
const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

/**
 * Checks the six-digit code from send-email-code and, on success, marks the
 * Firebase account's email as verified. Only then can /api/claim-code issue the
 * referral code.
 *
 * The hash binds the code to the uid, so a code emailed to one account cannot
 * be replayed against another. Five wrong tries burn the code.
 */

const MAX_ATTEMPTS = 5;

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        const user = await verifyFirebaseRequest(req);

        if (user.email_verified === true) {
            return res.status(200).json({ success: true, verified: true });
        }

        const code = String((req.body && req.body.code) || '').replace(/\D/g, '');
        if (code.length !== 6) {
            return res.status(400).json({ success: false, error: 'Enter the 6-digit code from your email.' });
        }

        const ref = admin.firestore().collection('email_codes').doc(user.uid);
        const snap = await ref.get();
        if (!snap.exists) {
            return res.status(400).json({ success: false, error: 'Request a new code first.' });
        }

        const data = snap.data() || {};
        const now = Date.now();

        if (now > Number(data.expiresAt || 0)) {
            await ref.delete().catch(() => {});
            return res.status(400).json({ success: false, error: 'That code has expired. Request a new one.' });
        }

        if (Number(data.attempts || 0) >= MAX_ATTEMPTS) {
            return res.status(429).json({ success: false, error: 'Too many wrong tries. Request a new code.' });
        }

        const expected = crypto.createHash('sha256').update(user.uid + ':' + code).digest('hex');
        if (expected !== data.codeHash) {
            await ref.update({ attempts: admin.firestore.FieldValue.increment(1) }).catch(() => {});
            return res.status(400).json({ success: false, error: 'That code is not correct.' });
        }

        await admin.auth().updateUser(user.uid, { emailVerified: true });
        await ref.delete().catch(() => {});

        return res.status(200).json({ success: true, verified: true });
    } catch (error) {
        const status = error?.statusCode || (error?.message?.toLowerCase().includes('token') ? 401 : 500);
        console.error('verify-email-code failed:', error.message);
        return res.status(status).json({
            success: false,
            error: status === 401 ? 'Please sign in again.' : 'Could not verify the code.'
        });
    }
};
