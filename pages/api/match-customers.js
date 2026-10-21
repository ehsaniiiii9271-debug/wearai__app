const admin = require('firebase-admin');
const { verifyFirebaseRequest } = require('../../lib/supabase');
const { measuredDimensions } = require('../../lib/fit-match');
const { listCustomers } = require('../../lib/customers');

/**
 * Step 1 of a campaign: register the garment and report the audience size.
 *
 * This used to read Postgres (`sellers`, `buyers`, `garments`) through
 * `lib/supabase.js`. That database is not configured in production at all, and
 * even when it was, seller provisioning wrote Firestore -- so the seller row it
 * looked up by `firebase_uid` could never exist and every call failed with
 * "Seller is not provisioned". Everything here now lives in Firestore, next to
 * the credits and codes the rest of the app already uses.
 *
 * The audience is every customer the seller has, not only those whose body
 * measurements happen to fall within 3 cm of this garment. Sellers asked to
 * reach their whole list; the measurement is carried into the email as
 * information instead of being used as a filter that silently dropped most of
 * them.
 *
 * Response contract is unchanged, so the installed Android build keeps working:
 *   { success, garmentId, matchCount }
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

const STORAGE_HOSTS = ['firebasestorage.googleapis.com', 'storage.googleapis.com'];

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const user = await verifyFirebaseRequest(req);
        ensureApp();
        const db = admin.firestore();

        const sellerSnap = await db.collection('sellers').doc(user.uid).get();
        if (!sellerSnap.exists) {
            return res.status(404).json({ error: 'Seller is not provisioned' });
        }

        const garmentSize = req.body?.garment_size || {};
        const dimensions = measuredDimensions(garmentSize);
        // Measurements are optional. The seller uploads a photo and writes a
        // message; the buyer checks the other sizes on the site. Requiring a
        // measurement meant every campaign first ran the photo through Gemini,
        // which is slow, costs a call, and fails outright when GEMINI_API_KEY is
        // missing -- for a field that is only printed in the email as context.
        for (const [key, value] of dimensions) {
            if (value < 20 || value > 300) {
                return res.status(400).json({ error: `Invalid garment ${key} measurement` });
            }
        }

        if (!req.body?.photo_url) return res.status(400).json({ error: 'Garment photo upload is required' });
        let photoUrl;
        try {
            photoUrl = new URL(String(req.body.photo_url));
        } catch {
            return res.status(400).json({ error: 'Garment photo URL is invalid' });
        }
        if (photoUrl.protocol !== 'https:' || !STORAGE_HOSTS.includes(photoUrl.hostname)) {
            return res.status(400).json({ error: 'Garment photo must be stored in Firebase Storage' });
        }

        const cleanSize = {};
        for (const [key, value] of dimensions) cleanSize[key] = value;

        const garmentRef = db
            .collection('sellers').doc(user.uid)
            .collection('garments').doc();

        await garmentRef.set({
            garmentId: garmentRef.id,
            sellerUid: user.uid,
            photoUrl: photoUrl.toString(),
            detectedSize: cleanSize,
            createdAt: Date.now()
        });

        const customers = await listCustomers(user.uid);

        return res.status(200).json({
            success: true,
            garmentId: garmentRef.id,
            matchCount: customers.length,
            customerCount: customers.length
        });
    } catch (error) {
        console.error('Customer matching failed:', error.message);
        const status = error.message.includes('token') || error.message.includes('Firebase') ? 401 : 500;
        return res.status(status).json({
            error: status === 401 ? 'Authentication failed' : 'Could not match customers'
        });
    }
};
