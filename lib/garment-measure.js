/**
 * Measuring a garment from a photo, as a library.
 *
 * This used to live only inside /api/measure-garment, which meant the try-on
 * route could not use it: the buyer had to press a button in the UI before the
 * numbers existed, and most buyers never did. The measurement now happens on the
 * server, automatically, on the first clothing photo -- the user uploads a
 * garment and gets a correctly-fitted result without being taught a workflow.
 *
 * Returns null instead of throwing when the model cannot measure anything. A
 * try-on that cannot measure the garment is still a try-on; a try-on that fails
 * because measurement failed is not.
 */

const {
    referenceFrom,
    buildPrompt,
    parseAiResponse,
    EYE_PUPIL_MM
} = require('./button-scale');

// Model names age out. Try the current ones in order and remember which
// answered, rather than pinning the endpoint to a name that may 404 tomorrow.
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest', 'gemini-1.5-flash'];

async function askGemini(apiKey, imageBase64, reference) {
    const requestBody = JSON.stringify({
        contents: [{
            parts: [
                { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
                { text: buildPrompt(reference) }
            ]
        }],
        // Measurements, not prose. Keep it cold, ask for JSON only, and give it
        // room: eight measurements plus the button block overflowed a
        // 1024-token cap and came back as a truncated object.
        generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 4096,
            responseMimeType: 'application/json',
            // 2.5 models spend output tokens "thinking" before they answer, and
            // that budget comes out of the same 4096 -- which truncated the JSON
            // mid-string. This is arithmetic, not reasoning.
            thinkingConfig: { thinkingBudget: 0 }
        }
    });

    for (const model of GEMINI_MODELS) {
        const attempt = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: requestBody,
                // This runs inline before the image generation, inside the same
                // 60 s function budget. A hung measuring call must not eat the
                // time the render needs.
                signal: AbortSignal.timeout(15000)
            }
        );

        if (attempt.ok) {
            const payload = await attempt.json();
            const text = payload?.candidates?.[0]?.content?.parts
                ?.map((part) => part.text || '')
                .join('') || '';
            const finishReason = payload?.candidates?.[0]?.finishReason || null;
            if (text) return { text, model, finishReason };
            return null;
        }

        const detail = await attempt.text();
        console.error(`Gemini ${model} -> ${attempt.status}:`, detail.slice(0, 200));
        // Only a missing/retired model is worth retrying; a bad key or a
        // blocked request will fail the same way for every name.
        if (attempt.status !== 404) return null;
    }
    return null;
}

function hasAnyMeasurement(measurements) {
    return Object.values(measurements || {}).some((value) => Number(value) > 0);
}

function stripDataUrl(value) {
    const raw = String(value || '');
    return raw.includes('base64,') ? raw.split('base64,')[1] : raw;
}

/**
 * @param {object} options
 * @param {string} options.imageBase64  the garment photo, data URL or bare base64
 * @param {string} [options.referenceType] 'auto' by default: let the model pick
 * @param {number} [options.ligne]      only for referenceType 'button'
 * @param {string} options.apiKey       GEMINI_API_KEY
 * @returns {Promise<null|{result: object, reference: object, fellBackToEye: boolean, model: string}>}
 */
async function measureGarment({ imageBase64, referenceType = 'auto', ligne = null, apiKey }) {
    const clean = stripDataUrl(imageBase64);
    if (!clean) throw new Error('No image was sent.');
    if (!apiKey) throw new Error('GEMINI_API_KEY is not configured on the server.');

    let reference = referenceFrom(referenceType, { ligne });
    const answer = await askGemini(apiKey, clean, reference);
    if (!answer) return null;

    let result;
    try {
        result = parseAiResponse(answer.text, reference);
    } catch (parseError) {
        console.error('garment measure: parse failed:', parseError.message);
        return null;
    }

    let fellBackToEye = false;

    // Nothing measurable with the reference we had: the eye is the next-best
    // constant-size object the model can see, and it is better than no numbers.
    const canFallBack = reference.type === 'button' || reference.type === 'auto';
    if (canFallBack && (!result.button || !hasAnyMeasurement(result.measurements))) {
        const eyeReference = referenceFrom('eye', {});
        const eyeAnswer = await askGemini(apiKey, clean, eyeReference);
        if (eyeAnswer) {
            try {
                const eyeResult = parseAiResponse(eyeAnswer.text, eyeReference);
                if (hasAnyMeasurement(eyeResult.measurements)) {
                    result = eyeResult;
                    reference = eyeReference;
                    fellBackToEye = true;
                }
            } catch (error) {
                console.error('garment measure: eye fallback failed:', error.message);
            }
        }
    }

    if (!hasAnyMeasurement(result.measurements)) return null;

    return {
        result: {
            ...result,
            referenceType: reference.type,
            referenceMm: reference.type === 'eye' ? EYE_PUPIL_MM : reference.mm,
            declaredLigne: ligne,
            fellBackToEye,
            // The scale came from the eye, so a button block in that reply
            // describes nothing the numbers rest on.
            button: reference.type === 'eye' ? null : result.button
        },
        reference,
        fellBackToEye,
        model: answer.model
    };
}

module.exports = { measureGarment, GEMINI_MODELS };
