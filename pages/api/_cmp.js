const { admin } = require('../../lib/supabase');

/**
 * TEMPORARY. Relays a body to a WaveSpeed model and fetches results, so the
 * model schema can be read from validation errors and outputs compared.
 * Delete after use.
 */
module.exports = async (req, res) => {
    if (req.headers['x-cmp'] !== 'wearai-cmp-2d81') return res.status(404).json({ error: 'Not found' });

    const key = (process.env.wavespeed || process.env.WAVESPEED_API_KEY || '').trim();
    if (!key) return res.status(500).json({ error: 'no key' });

    if (req.method === 'GET' && req.query.task) {
        const r = await fetch(`https://api.wavespeed.ai/api/v3/predictions/${encodeURIComponent(req.query.task)}/result`, {
            headers: { Authorization: `Bearer ${key}` }
        });
        return res.status(200).json({ status: r.status, body: (await r.text()).slice(0, 900) });
    }

    if (req.method === 'POST') {
        const model = String(req.query.model || '').trim();
        if (!model) return res.status(400).json({ error: 'model is required' });
        const submit = await fetch(`https://api.wavespeed.ai/api/v3/${model}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
            body: JSON.stringify(req.body || {})
        });
        return res.status(200).json({ status: submit.status, body: (await submit.text()).slice(0, 900) });
    }

    return res.status(405).json({ error: 'Method not allowed' });
};
