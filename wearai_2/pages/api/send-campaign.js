const { supabaseRequest, verifyFirebaseRequest, queryString } = require('../../lib/supabase');
const { matchesGarmentFit, measuredDimensions } = require('../../lib/fit-match');

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    try {
        const user = await verifyFirebaseRequest(req);
        const garmentId = String(req.body?.garment_id || '').trim();
        const promoText = String(req.body?.promo_text || '').trim();
        if (!garmentId) return res.status(400).json({ error: 'garment_id is required' });
        if (promoText.length > 2000) return res.status(400).json({ error: 'promo_text must be 2000 characters or fewer' });
        if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
            return res.status(503).json({ error: 'Email campaign service is not configured' });
        }

        const sellers = await supabaseRequest(`sellers?select=id,name&firebase_uid=eq.${encodeURIComponent(user.uid)}`);
        const seller = sellers?.[0];
        if (!seller) return res.status(404).json({ error: 'Seller is not provisioned' });
        const garments = await supabaseRequest(`garments?${queryString({
            select: 'id,detected_size,photo_url', id: `eq.${garmentId}`, seller_id: `eq.${seller.id}`
        })}`);
        const garment = garments?.[0];
        if (!garment) return res.status(404).json({ error: 'Garment not found' });

        const dimensions = measuredDimensions(garment.detected_size);
        if (dimensions.length === 0) return res.status(400).json({ error: 'Garment measurements are missing' });
        const photoUrl = new URL(String(garment.photo_url || ''));
        if (photoUrl.protocol !== 'https:' || !['firebasestorage.googleapis.com', 'storage.googleapis.com'].includes(photoUrl.hostname)) {
            return res.status(400).json({ error: 'Garment photo is missing or invalid' });
        }
        const buyers = await supabaseRequest(`buyers?${queryString({
            select: 'email,body_measurements', seller_id: `eq.${seller.id}`, consent_email: 'eq.true'
        })}`);
        const recipients = (buyers || []).filter(buyer => matchesGarmentFit(buyer, garment.detected_size));
        const measurementSummary = dimensions.map(([key, value]) => `${key}: ${value} cm`).join(', ');
        const sellerName = String(seller.name || 'WearAI').replace(/[\r\n<>]/g, '').slice(0, 80);
        const safeSellerName = escapeHtml(sellerName);
        const safePromoText = escapeHtml(promoText).replace(/\r\n?/g, '\n').replace(/\n/g, '<br>');

        for (let index = 0; index < recipients.length; index += 100) {
            const batch = recipients.slice(index, index + 100).map(buyer => ({
                from: `"${sellerName.replace(/["\\]/g, '')} via WearAI" <${process.env.RESEND_FROM_EMAIL}>`,
                to: [buyer.email],
                subject: 'New drop in your size is here!',
                html: `<p>Hi there,</p><p>${safeSellerName} has a new garment matching your size.</p>${safePromoText ? `<p>${safePromoText}</p>` : ''}<p>${escapeHtml(measurementSummary)}</p><p><img src="${escapeHtml(photoUrl.toString())}" alt="New garment from ${safeSellerName}" style="display:block;max-width:100%;height:auto" /></p><p>Discover it with WearAI.</p><p><a href="https://app.wearai.com">Open WearAI</a></p>`,
                attachments: [{ path: photoUrl.toString(), filename: 'new-garment.jpg' }]
            }));
            const response = await fetch('https://api.resend.com/emails/batch', {
                method: 'POST',
                headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(batch)
            });
            if (!response.ok) {
                const details = await response.text();
                throw new Error(`Resend rejected campaign: ${details}`);
            }
        }
        return res.status(200).json({ success: true, sentCount: recipients.length });
    } catch (error) {
        console.error('Campaign send failed:', error.message);
        const status = error.message.includes('token') || error.message.includes('Firebase') ? 401 : 500;
        return res.status(status).json({ error: status === 401 ? 'Authentication failed' : 'Could not send campaign' });
    }
};