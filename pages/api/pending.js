const { supabaseRequest, queryString } = require('../../lib/supabase');

module.exports = async (req, res) => {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
    const token = String(req.query.token || '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(token)) return res.status(400).json({ error: 'Invalid token' });

    try {
        const pending = await supabaseRequest(`buyers_pending?${queryString({
            select: 'seller_id,code_value,expires_at',
            temp_token: `eq.${token}`,
            expires_at: `gt.${new Date().toISOString()}`
        })}`);
        if (!pending?.length) return res.status(404).json({ error: 'Registration link expired or already used' });
        const sellers = await supabaseRequest(`sellers?${queryString({
            select: 'name,email', id: `eq.${pending[0].seller_id}`
        })}`);
        const seller = sellers?.[0];
        return res.status(200).json({
            success: true,
            sellerName: seller?.name || seller?.email?.split('@')[0] || 'WearAI seller',
            code: pending[0].code_value,
            expiresAt: pending[0].expires_at
        });
    } catch (error) {
        console.error('Pending registration lookup failed:', error.message);
        return res.status(500).json({ error: 'Could not load the registration link' });
    }
};