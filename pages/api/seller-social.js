const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

/**
 * Saves the seller's page handle -- the one printed on every buyer photo.
 *
 * Moved out of the app, which used to write `sellers/{uid}` straight through the
 * Firebase SDK. That made the "follow @wearai__ to unlock" screen decorative:
 * the field was disabled in the UI, but the client still had write access, so a
 * patched build (or a REST call with the user's own token) could set
 * `socialHandle` without touching the gate.
 *
 * The rule now lives here: no handle is written unless `followedWearAi` is true
 * on the seller document. The flag is set by api/seller-follow.js.
 */
module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const user = await verifyFirebaseRequest(req);

        const platform = String(req.body?.platform || '').trim().slice(0, 40);
        // Accept "@name" as typed and store the bare handle; the app prints "@"
        // itself when it draws the watermark.
        const handle = String(req.body?.handle || '').trim().replace(/^@+/, '').slice(0, 60);
        if (!handle) return res.status(400).json({ error: 'handle is required' });

        const ref = admin.firestore().collection('sellers').doc(user.uid);
        const snap = await ref.get();
        if (!snap.exists) return res.status(404).json({ error: 'Seller is not provisioned' });

        const seller = snap.data() || {};
        if (seller.followedWearAi !== true) {
            return res.status(403).json({
                error: 'Follow @wearai__ first. Open the app and tap Follow, then confirm.'
            });
        }

        await ref.set({
            socialPlatform: platform,
            socialHandle: handle,
            instagramPageId: handle
        }, { merge: true });

        return res.status(200).json({ success: true, handle });
    } catch (error) {
        const status = error?.statusCode || 401;
        return res.status(status).json({ error: error?.message || 'Could not save the page ID' });
    }
};
