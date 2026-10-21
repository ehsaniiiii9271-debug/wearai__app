const admin = require('firebase-admin');
const { verifyFirebaseRequest } = require('../../lib/supabase');
const { measuredDimensions } = require('../../lib/fit-match');
const { listCustomers } = require('../../lib/customers');

/**
 * Step 2 of a campaign: mail the garment to the seller's customers.
 *
 * Rewritten to match-customers' storage. The old version looked the seller up
 * in Postgres by `firebase_uid` and read a `buyers` table that nothing writes
 * to, so it could only ever answer "Seller is not provisioned". Customers now
 * come from `sellers/{uid}/customers`, which the claim path fills.
 *
 * Delivery is Resend. It needs BOTH RESEND_API_KEY and RESEND_FROM_EMAIL, and
 * the FROM address must be on a domain verified in the Resend account --
 * `onboarding@resend.dev` only delivers to the account owner, so it is refused
 * here rather than pretending to send.
 *
 * Response contract is unchanged for the Android build:
 *   { success, sentCount }
 */
function ensureApp() {
    if (admin.apps.length) return;
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n')
        })
    });
}

const RESEND_BATCH_ENDPOINT = 'https://api.resend.com/emails/batch';
const BATCH_SIZE = 100;
const APP_URL = 'https://wearai-app.vercel.app';

function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
}

function senderAddress() {
    const from = String(process.env.RESEND_FROM_EMAIL || '').trim();
    if (!from) return null;
    // Resend's testing sender only reaches the account owner. Accepting it here
    // would mean reporting a successful campaign that nobody received.
    if (from.toLowerCase().endsWith('@resend.dev')) return null;
    return from;
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const user = await verifyFirebaseRequest(req);
        ensureApp();
        const db = admin.firestore();

        const garmentId = String(req.body?.garment_id || '').trim();
        // The app no longer measures the garment, so it posts the photo straight
        // through. garment_id stays supported for builds already installed.
        const directPhotoUrl = String(req.body?.photo_url || '').trim();
        const promoText = String(req.body?.promo_text || '').trim();
        if (!garmentId && !directPhotoUrl) return res.status(400).json({ error: 'garment_id or photo_url is required' });
        if (promoText.length > 2000) {
            return res.status(400).json({ error: 'promo_text must be 2000 characters or fewer' });
        }

        const sellerSnap = await db.collection('sellers').doc(user.uid).get();
        if (!sellerSnap.exists) return res.status(404).json({ error: 'Seller is not provisioned' });
        const seller = sellerSnap.data() || {};

        let garment = {};
        let photoUrl = directPhotoUrl;

        if (garmentId) {
            const garmentSnap = await db
                .collection('sellers').doc(user.uid)
                .collection('garments').doc(garmentId).get();
            if (!garmentSnap.exists) return res.status(404).json({ error: 'Garment not found' });
            garment = garmentSnap.data() || {};
            photoUrl = String(garment.photoUrl || '');
        }

        if (!/^https:\/\//i.test(photoUrl)) {
            return res.status(400).json({ error: 'Garment photo is missing or invalid' });
        }

        const customers = await listCustomers(user.uid);
        if (customers.length === 0) {
            return res.status(400).json({
                error: 'No customers yet. Share your referral link — everyone who signs in through it lands here.'
            });
        }

        const from = senderAddress();
        if (!process.env.RESEND_API_KEY || !from) {
            return res.status(503).json({
                error: 'Email sending is not configured yet. Add RESEND_API_KEY and RESEND_FROM_EMAIL (a verified Resend domain).'
            });
        }

        const sellerName = String(seller.name || seller.email || 'WearAI').replace(/[\r\n<>]/g, '').slice(0, 80);
        const safeSellerName = escapeHtml(sellerName);
        const safePromo = escapeHtml(promoText).replace(/\r\n?/g, '\n').replace(/\n/g, '<br>');
        const dimensions = measuredDimensions(garment.detectedSize || {});
        const measurementLine = dimensions.length
            ? dimensions.map(([key, value]) => `${key} ${value} cm`).join(' · ')
            : '';

        const html = `<!DOCTYPE html>
<html><body style="margin:0;background:#0A0A0C;color:#F5F1E8;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px 24px">
    <p style="font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:#D4AF37;margin:0 0 18px">WearAI</p>
    <h1 style="font-size:22px;line-height:1.3;margin:0 0 12px">New from ${safeSellerName}</h1>
    ${safePromo ? `<p style="font-size:15px;line-height:1.6;color:rgba(255,255,255,.8);margin:0 0 20px">${safePromo}</p>` : ''}
    <p style="margin:0 0 20px">
      <img src="${escapeHtml(photoUrl)}" alt="New garment from ${safeSellerName}" style="display:block;width:100%;border-radius:16px" />
    </p>
    ${measurementLine ? `<p style="font-size:13px;line-height:1.6;color:rgba(255,255,255,.5);margin:0 0 20px">Garment measurements: ${escapeHtml(measurementLine)}</p>` : ''}
    <p style="margin:0 0 24px">
      <a href="${APP_URL}" style="display:inline-block;background:#fff;color:#000;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:999px">Try it on in WearAI</a>
    </p>
    <p style="font-size:12px;line-height:1.6;color:rgba(255,255,255,.3);margin:0">
      You are receiving this because you signed in through ${safeSellerName}'s WearAI link.
    </p>
  </div>
</body></html>`;

        let sentCount = 0;
        const failures = [];

        for (let index = 0; index < customers.length; index += BATCH_SIZE) {
            const batch = customers.slice(index, index + BATCH_SIZE).map((customer) => ({
                from: `"${sellerName.replace(/["\\]/g, '')} via WearAI" <${from}>`,
                to: [customer.email],
                subject: `New from ${sellerName}`,
                html,
                attachments: [{ path: photoUrl, filename: 'new-garment.jpg' }]
            }));

            const response = await fetch(RESEND_BATCH_ENDPOINT, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(batch)
            });

            if (!response.ok) {
                const detail = await response.text().catch(() => '');
                // One rejected batch must not lose the ones already accepted.
                console.error('Resend rejected a campaign batch:', response.status, detail.slice(0, 300));
                failures.push(...batch.map((item) => item.to[0]));
                continue;
            }
            sentCount += batch.length;
        }

        await db.collection('sellers').doc(user.uid).collection('garments').doc(garmentId)
            .set({ lastCampaign: { sentAt: Date.now(), sentCount, failedCount: failures.length, promoText } }, { merge: true });

        if (sentCount === 0) {
            return res.status(502).json({ error: 'The email provider rejected every message. Check the sender domain in Resend.' });
        }

        return res.status(200).json({
            success: true,
            sentCount,
            failedCount: failures.length,
            totalCustomers: customers.length
        });
    } catch (error) {
        console.error('Campaign send failed:', error.message);
        const status = error.message.includes('token') || error.message.includes('Firebase') ? 401 : 500;
        return res.status(status).json({
            error: status === 401 ? 'Authentication failed' : 'Could not send campaign'
        });
    }
};
