/**
 * Ask a vision model to read a photo and answer with JSON.
 *
 * This used to be Gemini, which had no credit on the account, so every
 * measurement failed silently and the try-on ran with no garment size at all --
 * which is why two photos with wildly different rulers produced identical
 * images. The account pays for AvalAI, so the measuring goes through the same
 * key as the render.
 *
 * Model choice is configuration, not code: TRYON_VISION_MODEL in Vercel. The
 * fallback is the cheap purpose-built vision model, so a flagship model being
 * rate-limited does not stop a measurement.
 */

const AVALAI_BASE_URL = 'https://api.avalai.ir/v1';

// A phone photo is 3000-4000 px wide and arrives as several megabytes of base64.
// Sending that whole thing costs upload time and inference time for detail the
// measurement does not need: a 20 cm ruler is still perfectly readable at
// 1400 px. Measured on the account's own photos, this is the difference between
// a call that fits the 60 s function budget and one that does not.
const MAX_EDGE_PX = 1400;

// gpt-6.1-terra read a 20 cm ruler and returned chest 55.7 cm against a known
// 56 cm -- 0.5% error, in 6.4 s. It is the primary for that reason.
// The fallback was cf.moondream3.1-9b-a2b, which AvalAI answers with "No such
// model" (tested live), so it was a fallback that could never fire.
const DEFAULT_MODEL = 'gpt-6.1-terra';
const DEFAULT_FALLBACK = 'gemini-3.8-flash';

let sharpLib = null;
function sharp() {
    if (!sharpLib) sharpLib = require('sharp');
    return sharpLib;
}

async function shrink(base64) {
    try {
        const buffer = Buffer.from(base64, 'base64');
        if (buffer.length <= 400 * 1024) return base64;
        const out = await sharp()
            .rotate() // honour the EXIF orientation or the garment is sideways
            .resize({ width: MAX_EDGE_PX, height: MAX_EDGE_PX, fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: 84 })
            .toBuffer();
        return out.toString('base64');
    } catch (error) {
        return base64; // a resize failure must not stop the measurement
    }
}

function modelList() {
    const primary = (process.env.TRYON_VISION_MODEL || DEFAULT_MODEL).trim();
    const fallback = (process.env.TRYON_VISION_FALLBACK_MODEL || DEFAULT_FALLBACK).trim();
    return [primary, fallback].filter((m, i, all) => m && all.indexOf(m) === i);
}

/**
 * @returns {Promise<null|{text: string, model: string}>}
 *   null when no model answered. Never throws: a try-on without a measurement is
 *   still a try-on.
 */
async function askVisionJson({ apiKey, prompt, imageBase64 }) {
    if (!apiKey || !prompt || !imageBase64) return null;

    const image = await shrink(imageBase64);

    for (const model of modelList()) {
        let response;
        try {
            response = await fetch(`${AVALAI_BASE_URL}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model,
                    messages: [{
                        role: 'user',
                        content: [
                            { type: 'text', text: prompt },
                            {
                                type: 'image_url',
                                // A data URL is what AvalAI documents for image
                                // input on the chat endpoint.
                                image_url: { url: `data:image/jpeg;base64,${image}` }
                            }
                        ]
                    }]
                    // No temperature and no max_tokens on purpose. The newest
                    // OpenAI models reject both -- max_tokens was replaced by
                    // max_completion_tokens, and temperature other than 1 is
                    // refused -- and a 400 here silently disabled the whole
                    // measurement. The prompt already demands JSON only.
                }),
                // Runs inline before the render, inside the same 60 s function
                // budget. 25 s leaves the render its share; a slower answer is
                // abandoned rather than failing the whole try-on.
                signal: AbortSignal.timeout(25000)
            });
        } catch (error) {
            console.error(`vision (${model}): request failed:`, error.message);
            continue;
        }

        if (!response.ok) {
            const detail = await response.text();
            console.error(`vision (${model}) -> ${response.status}:`, detail.slice(0, 200));
            // 401/403 will fail the same way on every model, so stop early
            // rather than burning a second call.
            if (response.status === 401 || response.status === 403) return null;
            continue;
        }

        let payload;
        try {
            payload = await response.json();
        } catch (error) {
            console.error(`vision (${model}): unreadable response`);
            continue;
        }

        const text = payload?.choices?.[0]?.message?.content || '';
        if (typeof text === 'string' && text.trim()) return { text, model };
        console.error(`vision (${model}): empty answer`);
    }

    return null;
}

module.exports = { askVisionJson, AVALAI_BASE_URL };
