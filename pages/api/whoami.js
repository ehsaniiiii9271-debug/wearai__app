const { verifyFirebaseRequest } = require('../../lib/supabase');
const { isAdminUser } = require('../../lib/admin');

/**
 * "Am I an admin?" — asked by the app instead of hardcoding the answer.
 *
 * The Android build used to carry the owner's email and uid in AdminHelper, and
 * the public web app carried the same two values in firebase-config.js, which is
 * served as a static file. Anyone who looked knew exactly which account to
 * target, and the list could only be changed by shipping a new APK.
 *
 * The allowlist now lives in `admins/{uid}`. This returns only the caller's own
 * answer — it never reveals who else is on the list.
 */
module.exports = async (req, res) => {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const user = await verifyFirebaseRequest(req);
        const isAdmin = await isAdminUser(user);
        return res.status(200).json({ isAdmin });
    } catch (error) {
        const status = error?.statusCode || (error?.message?.toLowerCase().includes('token') ? 401 : 500);
        return res.status(status).json({ error: status === 401 ? 'Authentication failed' : 'Could not check access' });
    }
};
