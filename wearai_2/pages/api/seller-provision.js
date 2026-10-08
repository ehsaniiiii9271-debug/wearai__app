const { admin, verifyFirebaseRequest } = require('../../lib/supabase');
const { provisionSeller } = require('../../lib/link-pool');

/**
 * Registers a seller and pins their pk_live_ key.
 *
 * Backed by Firestore, matching the rest of the referral-link feature: the
 * buyer redeems inside the app via api/redeem-code.js, which reads
 * `referral_codes/{code}` from Firestore. Codes and credits therefore have to
 * live there too.
 *
 * This used to call the Supabase `provision_seller_purchase` RPC. That RPC is
 * gone (the migration was reverted), so the call was returning 500 and the
 * seller never received a key -- the dashboard showed an empty link card. The
 * endpoint is now self-contained.
 *
 * Credits are not granted here. `orderId`, when supplied, is only verified so a
 * caller cannot claim a purchase that is not theirs. The payment path credits
 * the seller; provisioning must not do it twice.
 */
module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const user = await verifyFirebaseRequest(req);
        const publicKey = String(req.body?.public_key || '').trim();
        const orderId = String(req.body?.order_id || '').trim();

        if (!/^pk_live_[A-Za-z0-9_-]{1,}$/.test(publicKey)) {
            return res.status(400).json({ error: 'Invalid public key' });
        }
        if (!user.email) {
            return res.status(400).json({ error: 'Seller email is unavailable' });
        }

        if (orderId) {
            const order = await admin.firestore().collection('orders').doc(orderId).get();
            const purchase = order.exists ? order.data() : null;
            if (!purchase || purchase.uid !== user.uid || !['confirmed', 'finished'].includes(purchase.status)) {
                return res.status(403).json({ error: 'Paid order could not be verified' });
            }
        }

        const seller = await provisionSeller({
            uid: user.uid,
            email: user.email,
            name: user.name,
            publicKey
        });

        return res.status(200).json({
            success: true,
            sellerId: seller.uid,
            publicKey: seller.publicKey,
            credits: seller.credits,
            created: seller.created
        });
    } catch (error) {
        console.error('Seller provisioning failed:', error.message);
        const status = error.message.includes('token') || error.message.includes('Firebase') ? 401 : 500;
        return res.status(status).json({ error: status === 401 ? 'Authentication failed' : 'Could not provision seller' });
    }
};
