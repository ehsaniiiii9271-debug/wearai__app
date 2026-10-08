const { supabaseRequest, verifyFirebaseRequest, queryString } = require('../../lib/supabase');

const MEASUREMENT_KEYS = ['chest', 'waist', 'hip', 'height', 'arm', 'thigh', 'calf'];

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    try {
        const user = await verifyFirebaseRequest(req);
        if (!user.email) return res.status(400).json({ error: 'Buyer email is unavailable' });

        const measurements = {};
        for (const key of MEASUREMENT_KEYS) {
            const rawValue = req.body?.body_measurements?.[key];
            if (rawValue === undefined || rawValue === null || rawValue === '') continue;
            const value = Number(rawValue);
            if (!Number.isFinite(value) || value < 20 || value > 300) {
                return res.status(400).json({ error: `Invalid ${key} measurement` });
            }
            measurements[key] = value;
        }
        if (Object.keys(measurements).length === 0) {
            return res.status(400).json({ error: 'At least one body measurement is required' });
        }

        const buyers = await supabaseRequest(`buyers?${queryString({
            select: 'id,body_measurements', email: `eq.${user.email.toLowerCase()}`
        })}`);
        if (!buyers?.length) return res.status(200).json({ success: true, stored: false });

        const mergedMeasurements = { ...(buyers[0].body_measurements || {}), ...measurements };
        await supabaseRequest(`buyers?id=eq.${encodeURIComponent(buyers[0].id)}`, {
            method: 'PATCH',
            prefer: 'return=minimal',
            body: { body_measurements: mergedMeasurements }
        });
        return res.status(200).json({ success: true, stored: true });
    } catch (error) {
        console.error('Buyer measurements update failed:', error.message);
        const status = error.message.includes('token') || error.message.includes('Firebase') ? 401 : 500;
        return res.status(status).json({ error: status === 401 ? 'Authentication failed' : 'Could not save body measurements' });
    }
};