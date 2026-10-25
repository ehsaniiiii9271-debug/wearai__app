const { verifyFirebaseRequest } = require('../../lib/supabase');

/**
 * Virtual try-on through WaveSpeed (BRIA's try-on model).
 *
 * Replaces the free Hugging Face Space that used to sit at /api/tryon-free: that
 * one ran a research model under a non-commercial licence on someone else's
 * machine, which is fine for a demo and wrong for a product brands pay for.
 * BRIA is licensed for commercial use and is the reason this endpoint exists.
 *
 * Contract is unchanged from the old one, so the Android client does not care:
 *   request  { userPhotoBase64, clothingPhotosBase64: [string] }
 *   response { success, imageBase64, resultUrl }
 *
 * WaveSpeed is asynchronous -- submit, then poll. BRIA finishes in roughly 10-20
 * seconds and this function is allowed 60, so it waits inline and hands back the
 * image rather than making the client poll a second endpoint.
 */

const WAVESPEED_BASE = 'https://api.wavespeed.ai/api/v3';
const MODEL = 'bria/virtual-try-on';

// Leave headroom under the 60s function limit: the download still has to happen.
const DEADLINE_MS = 48000;
const POLL_INTERVAL_MS = 2000;

function apiKey() {
    return (process.env.wavespeed || process.env.WAVESPEED_API_KEY || '').trim();
}

function asDataUrl(value) {
    const raw = String(value || '');
    if (!raw) return '';
    // WaveSpeed takes either form. A URL must be passed through untouched --
    // wrapping it as base64 produces 'data:image/png;base64,https://...', which
    // it rejects with a message about the reference not being a URL or base64.
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    if (raw.startsWith('data:')) return raw;
    // Assume PNG when the client sent a bare base64 string.
    return `data:image/png;base64,${raw}`;
}

async function submit(key, personImage, garmentImages, prompt) {
    const response = await fetch(`${WAVESPEED_BASE}/${MODEL}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
            image: personImage,
            reference_images: garmentImages,
            output_format: 'png',
            // Optional. BRIA uses it as guidance -- it is the only lever we have
            // against it cropping long trousers into shorts.
            prompt
        })
    });

    const text = await response.text();
    if (!response.ok) {
        throw new Error(`WaveSpeed rejected the task (${response.status}): ${text.slice(0, 200)}`);
    }
    const payload = JSON.parse(text);
    const id = payload?.data?.id;
    if (!id) throw new Error('WaveSpeed did not return a task id.');
    return id;
}

async function waitForResult(key, taskId) {
    const started = Date.now();
    while (Date.now() - started < DEADLINE_MS) {
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));

        const response = await fetch(`${WAVESPEED_BASE}/predictions/${taskId}/result`, {
            headers: { Authorization: `Bearer ${key}` }
        });
        if (!response.ok) continue;

        const payload = await response.json();
        const data = payload?.data || {};
        const status = data.status;

        if (status === 'completed') {
            const url = data.outputs?.[0];
            if (!url) throw new Error('The try-on finished without an image.');
            return url;
        }
        if (['failed', 'cancelled', 'timeout', 'deleted'].includes(status)) {
            throw new Error(`The try-on ${status}.`);
        }
    }
    throw new Error('The try-on is taking longer than expected. Try again.');
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        await verifyFirebaseRequest(req);

        const body = req.body || {};
        const person = asDataUrl(body.userPhotoBase64 || body.personImage || body.image);
        const garments = (Array.isArray(body.clothingPhotosBase64)
            ? body.clothingPhotosBase64
            : [body.clothingPhotosBase64 || body.garment])
            .filter(Boolean)
            .map(asDataUrl)
            // BRIA accepts one to three references; more than three is ignored
            // rather than rejected, so trim here to keep the payload small.
            .slice(0, 3);

        if (!person || garments.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Both the person photo and at least one garment photo are required.'
            });
        }

        const key = apiKey();
        if (!key) {
            return res.status(503).json({ success: false, error: 'The image service is not configured.' });
        }

        // Without guidance BRIA rendered a pyjama set's long trousers as shorts:
        // it saw a garment on a hanger, not a full-length pair. This default
        // tells it not to shorten anything, and the client can override it.
        const DEFAULT_PROMPT = 'Dress the person in the garment exactly as shown. Keep every part of it at its real length — full-length sleeves and full-length trousers down to the ankles. Never shorten, crop or turn trousers into shorts.';
        const prompt = typeof body.prompt === 'string' && body.prompt.trim()
            ? body.prompt.trim().slice(0, 1200)
            : DEFAULT_PROMPT;
        const taskId = await submit(key, person, garments, prompt);
        const resultUrl = await waitForResult(key, taskId);

        const imageResponse = await fetch(resultUrl);
        if (!imageResponse.ok) {
            return res.status(502).json({ success: false, error: 'The generated image could not be downloaded.' });
        }
        const imageBase64 = Buffer.from(await imageResponse.arrayBuffer()).toString('base64');

        return res.status(200).json({ success: true, imageBase64, resultUrl, taskId });
    } catch (error) {
        const status = error?.statusCode || (error?.message?.toLowerCase().includes('token') ? 401 : 500);
        console.error('try-on failed:', error.message);
        return res.status(status).json({
            success: false,
            error: status === 401 ? 'Authentication failed' : (error.message || 'The try-on failed.')
        });
    }
};
