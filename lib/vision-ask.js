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

// gpt-6.1-terra is the strongest visual reasoner on the account's base tier.
// The fallback was cf.moondream3.1-9b-a2b, which AvalAI answers with "No such
// model" -- tested live -- so it was a fallback that could never fire.
// gemini-3.8-flash is on the same base tier and was verified live.
const DEFAULT_MODEL = 'gpt-6.1-terra';
const DEFAULT_FALLBACK = 'gemini-3.8-flash';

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
                                image_url: { url: `data:image/jpeg;base64,${imageBase64}` }
                            }
                        ]
                    }]
                    // No temperature and no max_tokens on purpose. The newest
                    // OpenAI models reject both -- max_tokens was replaced by
                    // max_completion_tokens, and temperature other than 1 is
                    // refused -- and a 400 here silently disabled the whole
                    // measurement. The prompt already demands JSON only.
                }),
                // This runs inline before the render, inside the same 60 s
                // function budget.
                signal: AbortSignal.timeout(20000)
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
