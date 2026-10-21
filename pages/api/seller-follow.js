const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

/**
 * Records that a seller says they followed @wearai__.
 *
 * Instagram gives no API to check whether one account follows another -- Basic
 * Display and the Graph API only expose the authenticated user's own profile,
 * and `business_discovery` needs a business account plus app review. So this
 * cannot be a verification. What it can be is a server-side record: the flag
 * lives on the seller document instead of in the app's preferences, survives a
 * reinstall, is visible in the console, and can be revoked by clearing it.
 *
 * The gate itself is enforced in api/seller-social.js, which refuses to write a
 * handle unless this flag is set. A patched client cannot skip it.
 */
module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const user = await verifyFirebaseRequest(req);
        const followed = req.body?.followed !== false;

        const ref = admin.firestore().collection('sellers').doc(user.uid);
        const snap = await ref.get();
        if (!snap.exists) return res.status(404).json({ error: 'Seller is not provisioned' });

        await ref.set({
            followedWearAi: followed,
            followedAt: followed ? admin.firestore.FieldValue.serverTimestamp() : null
        }, { merge: true });

        return res.status(200).json({ success: true, followedWearAi: followed });
    } catch (error) {
        const status = error?.statusCode || 401;
        return res.status(status).json({ error: error?.message || 'Could not record the follow' });
    }
};
