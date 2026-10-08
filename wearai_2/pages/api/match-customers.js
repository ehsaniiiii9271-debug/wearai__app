const { supabaseRequest, verifyFirebaseRequest, queryString } = require('../../lib/supabase');
const { matchesGarmentFit, measuredDimensions } = require('../../lib/fit-match');

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    try {
        const user = await verifyFirebaseRequest(req);
        const garmentSize = req.body?.garment_size || {};
        const dimensions = measuredDimensions(garmentSize);
        if (dimensions.length === 0) return res.status(400).json({ error: 'At least one garment measurement is required' });
        for (const [key, value] of dimensions) {
            if (value < 20 || value > 300) return res.status(400).json({ error: `Invalid garment ${key} measurement` });
        }

        const sellers = await supabaseRequest(`sellers?select=id&firebase_uid=eq.${encodeURIComponent(user.uid)}`);
        const seller = sellers?.[0];
        if (!seller) return res.status(404).json({ error: 'Seller is not provisioned' });

        let photoUrl = null;
        if (req.body?.photo_url) {
            photoUrl = new URL(String(req.body.photo_url));
            if (photoUrl.protocol !== 'https:' || !['firebasestorage.googleapis.com', 'storage.googleapis.com'].includes(photoUrl.hostname)) {
                return res.status(400).json({ error: 'Garment photo must be stored in Firebase Storage' });
            }
        }
        if (!photoUrl) return res.status(400).json({ error: 'Garment photo upload is required' });

        const garments = await supabaseRequest('garments', {
            method: 'POST',
            prefer: 'return=representation',
            body: [{
                seller_id: seller.id,
                photo_url: photoUrl.toString(),
                detected_size: garmentSize
            }]
        });
        const buyers = await supabaseRequest(`buyers?${queryString({
            select: 'id,body_measurements',
            seller_id: `eq.${seller.id}`,
            consent_email: 'eq.true'
        })}`);
        const matchCount = (buyers || []).filter(buyer => matchesGarmentFit(buyer, garmentSize)).length;
        return res.status(200).json({ success: true, garmentId: garments?.[0]?.id, matchCount });
    } catch (error) {
        console.error('Customer matching failed:', error.message);
        const status = error.message.includes('token') || error.message.includes('Firebase') ? 401 : 500;
        return res.status(status).json({ error: status === 401 ? 'Authentication failed' : 'Could not match customers' });
    }
};