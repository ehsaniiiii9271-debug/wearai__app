const bcrypt = require('bcryptjs');
const { supabaseRequest } = require('../../lib/supabase');

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const { email, password, token, body_measurements: measurements = {}, consent_email: consentEmail = false } = req.body || {};
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (typeof password !== 'string' || !/^\S+@\S+\.\S+$/.test(normalizedEmail) || normalizedEmail.length > 254 || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72 || !token) {
        return res.status(400).json({ error: 'Valid email, password (8+ characters), and token are required' });
    }
    if (!/^[0-9a-f-]{36}$/i.test(String(token))) return res.status(400).json({ error: 'Invalid registration token' });

    const allowedMeasurements = ['chest', 'waist', 'hip', 'height'];
    const cleanMeasurements = {};
    for (const key of allowedMeasurements) {
        if (measurements?.[key] === undefined || measurements?.[key] === null) continue;
        const value = Number(measurements[key]);
        if (!Number.isFinite(value) || value < 20 || value > 300) {
            return res.status(400).json({ error: `Invalid ${key} measurement` });
        }
        cleanMeasurements[key] = value;
    }

    try {
        const passwordHash = await bcrypt.hash(password, 12);
        const result = await supabaseRequest('rpc/complete_buyer_registration', {
            method: 'POST',
            body: {
                p_token: token,
                p_email: normalizedEmail,
                p_password_hash: passwordHash,
                p_body_measurements: cleanMeasurements,
                p_consent_email: consentEmail === true
            }
        });
        const buyer = Array.isArray(result) ? result[0] : result;
        return res.status(201).json({ success: true, buyerId: buyer?.buyer_id, sellerName: buyer?.seller_name });
    } catch (error) {
        const message = error.message.includes('duplicate key') ? 'This email already has a WearAI buyer account'
            : error.message.includes('PENDING_TOKEN_INVALID_OR_EXPIRED') ? 'Registration link expired or already used'
                : 'Could not complete registration';
        const status = error.message.includes('duplicate key') ? 409
            : error.message.includes('PENDING_TOKEN_INVALID_OR_EXPIRED') ? 410 : 500;
        console.error('Buyer registration failed:', error.message);
        return res.status(status).json({ error: message });
    }
};