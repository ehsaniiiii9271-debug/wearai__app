const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

// Every field the per-category measurement tabs can send (cm; shoeSize is EU).
const MEASUREMENT_KEYS = [
    'height', 'chest', 'waist', 'hip', 'shoulder', 'arm', 'sleeve', 'thigh', 'inseam', 'outseam',
    'skirtLength', 'torsoLength', 'footLength', 'footWidth', 'shoeSize', 'head', 'wrist', 'neck',
    'scarfLength'
];

/**
 * Stores a buyer's body measurements.
 *
 * This used to go to Supabase, but SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY were
 * never set in Vercel, so every call threw "Supabase server configuration is
 * missing" and the app showed "Could not sync measurements yet" on every single
 * generation. The project runs on Firebase, so they live there now.
 */
module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const user = await verifyFirebaseRequest(req);

        const measurements = {};
        for (const key of MEASUREMENT_KEYS) {
            const rawValue = req.body?.body_measurements?.[key];
            if (rawValue === undefined || rawValue === null || rawValue === '') continue;
            const value = Number(rawValue);
            // A chest of 4 cm or 300 cm is a typo, not a person (a wrist is
            // ~14-20 cm, a foot width ~9-12 cm, so the floor is 5).
            if (!Number.isFinite(value) || value < 5 || value > 300) {
                return res.status(400).json({ error: `Invalid ${key} measurement` });
            }
            measurements[key] = value;
        }

        if (Object.keys(measurements).length === 0) {
            return res.status(400).json({ error: 'At least one body measurement is required' });
        }

        await admin.firestore().collection('buyers').doc(user.uid).set({
            uid: user.uid,
            email: (user.email || '').toLowerCase(),
            bodyMeasurements: measurements,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        return res.status(200).json({ success: true, stored: true });
    } catch (error) {
        console.error('Buyer measurements update failed:', error.message);
        const status = error.message.includes('token') || error.message.includes('Firebase') ? 401 : 500;
        return res.status(status).json({ error: status === 401 ? 'Authentication failed' : 'Could not save body measurements' });
    }
};
