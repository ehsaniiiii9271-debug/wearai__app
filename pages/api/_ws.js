const { verifyFirebaseRequest } = require('../../lib/supabase');

/**
 * TEMPORARY. Lists the model ids this key can actually see, so the try-on
 * endpoint is written against real names instead of guesses. Delete after use.
 */
module.exports = async (req, res) => {
    if (req.headers['x-probe'] !== 'wearai-models-7c31') return res.status(404).json({ error: 'Not found' });

    const key = (process.env.wavespeed || process.env.WAVESPEED_API_KEY || '').trim();
    if (!key) return res.status(500).json({ error: 'no key' });

    // Result mode: GET /api/_ws?task=<id>
    if (req.method === 'GET' && req.query.task) {
        const r = await fetch(`https://api.wavespeed.ai/api/v3/predictions/${encodeURIComponent(req.query.task)}/result`, {
            headers: { Authorization: `Bearer ${key}` }
        });
        return res.status(200).json({ status: r.status, body: (await r.text()).slice(0, 900) });
    }

    // Proxy mode: relay a raw body to a model so its validation error tells us
    // the real schema. POST /api/_ws?model=bria/virtual-try-on
    if (req.method === 'POST') {
        const model = String(req.query.model || '').trim();
        if (!model) return res.status(400).json({ error: 'model is required' });
        const submit = await fetch(`https://api.wavespeed.ai/api/v3/${model}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
            body: JSON.stringify(req.body || {})
        });
        return res.status(200).json({ status: submit.status, body: (await submit.text()).slice(0, 800) });
    }

    try {
        const r = await fetch('https://api.wavespeed.ai/api/v3/models', {
            headers: { Authorization: `Bearer ${key}` }
        });
        const text = await r.text();
        if (!r.ok) return res.status(200).json({ status: r.status, body: text.slice(0, 300) });

        const payload = JSON.parse(text);
        const list = payload?.data?.models || payload?.data || payload?.models || [];
        const ids = (Array.isArray(list) ? list : []).map((m) => (typeof m === 'string' ? m : (m.id || m.model_id || m.name))).filter(Boolean);

        const match = (re) => ids.filter((id) => re.test(id));
        return res.status(200).json({
            total: ids.length,
            tryon: match(/try.?on|tryon|vton/i).slice(0, 40),
            edit: match(/edit|kontext|nano.?banana|seedream/i).slice(0, 40),
            sample: ids.slice(0, 15)
        });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
};
