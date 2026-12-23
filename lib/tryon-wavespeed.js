const { verifyFirebaseRequest } = require("./supabase");

/**
 * Virtual try-on through WaveSpeed.
 *
 * Was BRIA ($0.04/run), now GPT Image 2.5 ($0.024/run). Side by side on the same
 * two photos, GPT kept the pose, background and hands exactly and reproduced the
 * garment's buttons and print more faithfully -- and costs 40% less. BRIA stays
 * mentioned because it was the licensed-commercial choice that replaced the old
 * free Hugging Face Space; it is the fallback if this model regresses.
 *
 * Contract is unchanged from the old one, so neither client cares:
 *   request  { userPhotoBase64, clothingPhotosBase64: [string], prompt? }
 *   response { success, imageBase64, resultUrl }
 *
 * WaveSpeed is asynchronous -- submit, then poll. This function is allowed 60s
 * and the model finishes in roughly 15-25s, so it waits inline.
 */

const WAVESPEED_BASE = 'https://api.wavespeed.ai/api/v3';
const MODEL = 'openai/gpt-image-2.5-sunburst/edit';

// Leave headroom under the 60s function limit: the download still has to happen.
const DEADLINE_MS = 48000;
const POLL_INTERVAL_MS = 2000;

const DEFAULT_PROMPT =
    'Dress the person in the garments shown in the garment photos: same colour, print, fabric, ' +
    'design, sleeve length and hem length. A short-sleeve top stays short-sleeved and a ' +
    'long-sleeve top stays long-sleeved; shorts stay shorts and stop above the knee; ' +
    'full-length trousers reach the ankles. Never lengthen, shorten, crop or change the design ' +
    'of any garment. The FIT (how tight or loose the garment sits) follows the body ' +
    'measurements given below, not how it looks on the model in the garment photo. Keep the ' +
    'person\'s face, hair, body position, pose, hands, background and camera angle exactly as ' +
    'in the first image. Only the clothing changes.';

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

async function submit(key, images, prompt) {
    const response = await fetch(`${WAVESPEED_BASE}/${MODEL}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ prompt, images })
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
            // The model takes up to 16 references; five is what the app allows.
            .slice(0, 5);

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

        // The model sees a numbered pile of images and needs telling which is
        // which; without this it will happily dress the garment in the person.
        const clientPrompt = typeof body.prompt === 'string' && body.prompt.trim()
            ? body.prompt.trim().slice(0, 1200)
            : DEFAULT_PROMPT;
        const prompt = `Image 1 is the person. ${garments.length > 1 ? `Images 2 to ${garments.length + 1} are the garments.` : 'Image 2 is the garment.'} ${clientPrompt}`;

        const taskId = await submit(key, [person, ...garments], prompt);
        const resultUrl = await waitForResult(key, taskId);

        const imageResponse = await fetch(resultUrl);
        if (!imageResponse.ok) {
            return res.status(502).json({ success: false, error: 'The generated image could not be downloaded.' });
        }
        const imageBase64 = Buffer.from(await imageResponse.arrayBuffer()).toString('base64');

        return res.status(200).json({ success: true, imageBase64, resultUrl, taskId, model: MODEL });
    } catch (error) {
        const status = error?.statusCode || (error?.message?.toLowerCase().includes('token') ? 401 : 500);
        console.error('try-on failed:', error.message);
        return res.status(status).json({
            success: false,
            error: status === 401 ? 'Authentication failed' : (error.message || 'The try-on failed.')
        });
    }
};
