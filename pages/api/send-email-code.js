const crypto = require('crypto');
const { admin, verifyFirebaseRequest } = require('../../lib/supabase');
const verifyEmail = require('../../lib/verify-email');

/**
 * Emails a six-digit confirmation code to the signed-in account.
 *
 * The code is what proves the person can read that mailbox before a paid
 * referral code is handed out. Stored hashed, with an expiry and an attempt
 * counter, in email_codes/{uid} -- never in the user document.
 */

const TTL_MS = 10 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

function hashCode(uid, code) {
    return crypto.createHash('sha256').update(uid + ':' + code).digest('hex');
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        const user = await verifyFirebaseRequest(req);

        if (user.email_verified === true) {
            return res.status(200).json({ success: true, verified: true });
        }
        if (!user.email) {
            return res.status(400).json({ success: false, error: 'This account has no email address.' });
        }
        if (!verifyEmail.isConfigured()) {
            return res.status(503).json({
                success: false,
                code: 'EMAIL_NOT_CONFIGURED',
                error: 'Email sending is not configured yet. Sign in with Google instead.'
            });
        }

        const ref = admin.firestore().collection('email_codes').doc(user.uid);
        const snap = await ref.get();
        const prev = snap.exists ? snap.data() : null;
        const now = Date.now();

        if (prev && prev.sentAt && now - prev.sentAt < RESEND_AFTER_MS) {
            const wait = Math.ceil((RESEND_AFTER_MS - (now - prev.sentAt)) / 1000);
            return res.status(429).json({
                success: false,
                error: `We just sent a code. Please wait ${wait} seconds before asking again.`,
                retryAfterSeconds: wait
            });
        }

        const code = String(crypto.randomInt(100000, 1000000));

        await ref.set({
            email: user.email,
            codeHash: hashCode(user.uid, code),
            expiresAt: now + TTL_MS,
            sentAt: now,
            attempts: 0
        });

        try {
            await verifyEmail.sendVerificationCode({
                to: user.email,
                code,
                sellerName: req.body && req.body.sellerName ? String(req.body.sellerName) : '',
                minutes: Math.round(TTL_MS / 60000)
            });
        } catch (error) {
            console.error('send-email-code: send failed:', error.message);
            return res.status(502).json({ success: false, error: 'We could not send the email. Please try again.' });
        }

        return res.status(200).json({
            success: true,
            sent: true,
            expiresInSeconds: Math.round(TTL_MS / 1000)
        });
    } catch (error) {
        const status = error?.statusCode || (error?.message?.toLowerCase().includes('token') ? 401 : 500);
        console.error('send-email-code failed:', error.message);
        return res.status(status).json({
            success: false,
            error: status === 401 ? 'Please sign in again.' : 'Could not send the code.'
        });
    }
};
