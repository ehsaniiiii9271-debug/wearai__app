const { verifyFirebaseRequest } = require('../../lib/supabase');
const {
    referenceFrom,
    buildPrompt,
    parseAiResponse,
    BUTTON_LIGNES,
    EYE_PUPIL_MM
} = require('../../lib/button-scale');

/**
 * Garment size from a photo that has no ruler, no battery and no A4 sheet.
 *
 * Brand photos are shot on a model in a studio. There is nothing in frame with a
 * known size -- except the garment's own buttons, which are made to a
 * standardised ligne system (1L = 0.635 mm), and, failing that, the model's eye
 * (a pupil is about 11.7 mm across in an adult, remarkably constant).
 *
 * The order matters and is the point of this endpoint: try the button, and if
 * the model reports that there is no button in the photo, retry with the eye
 * automatically. lib/button-scale.js holds the maths and the prompt; this is the
 * HTTP skin: authenticate, call Gemini, parse, hand back the numbers *and* the
 * sentence explaining what they rest on.
 *
 * This is a fallback, not a tape measure. A button on a 300px-tall photo is a
 * handful of pixels wide, so the scale error is a few percent. The response
 * carries `confidence` and `explain` for exactly that reason -- show them.
 *
 * Request  { imageBase64, referenceType: 'button' | 'eye', ligne?: number }
 * Response { success, result: { measurements, button, confidence, explain, ... } }
 */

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
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: requestBody }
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

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        await verifyFirebaseRequest(req);

        const body = req.body || {};
        const rawImage = body.imageBase64 || body.image || '';
        if (!rawImage) {
            return res.status(400).json({ success: false, error: 'No image was sent.' });
        }

        // A buyer holding an AA battery, a ruler or an A4 sheet gives a far
        // better scale than a button, so those are accepted first-class. Button
        // and eye remain the fallback for studio photos that have none of them.
        const REFERENCE_TYPES = ['button', 'eye', 'battery_aa', 'ruler_30cm', 'a4_paper'];
        const requestedType = REFERENCE_TYPES.includes(body.referenceType) ? body.referenceType : 'button';

        // A seller who knows the button size can state it; otherwise the model
        // reads it off the photo and we report what it found.
        const ligne = body.ligne === undefined || body.ligne === null || body.ligne === ''
            ? null
            : Number(body.ligne);
        if (ligne !== null && !BUTTON_LIGNES.includes(ligne)) {
            return res.status(400).json({
                success: false,
                error: `Unknown button size ${body.ligne}L. Standard sizes are: ${BUTTON_LIGNES.map((l) => l + 'L').join(', ')}.`
            });
        }

        const apiKey = (process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY') {
            return res.status(503).json({
                success: false,
                error: 'GEMINI_API_KEY is not configured on the server.'
            });
        }

        const clean = String(rawImage).includes('base64,')
            ? String(rawImage).split('base64,')[1]
            : String(rawImage);

        let reference = referenceFrom(requestedType, { ligne });
        let answer = await askGemini(apiKey, clean, reference);
        if (!answer) {
            return res.status(502).json({ success: false, error: 'The measuring service did not answer.' });
        }

        let result;
        try {
            result = parseAiResponse(answer.text, reference);
        } catch (parseError) {
            // Hand back what the model actually said. Without it the only
            // symptom is 'not valid JSON', which says nothing about why.
            console.error('parse failed, raw:', answer.text.slice(0, 400));
            return res.status(502).json({
                success: false,
                error: parseError.message,
                finishReason: answer.finishReason,
                rawPreview: answer.text.slice(0, 400)
            });
        }
        let fellBackToEye = false;

        // No button in the photo, or a button but nothing measurable: the eye is
        // the next-best constant-size object the model can see.
        if (requestedType === 'button' && (!result.button || !hasAnyMeasurement(result.measurements))) {
            const eyeReference = referenceFrom('eye', {});
            const eyeAnswer = await askGemini(apiKey, clean, eyeReference);
            if (eyeAnswer) {
                const eyeResult = parseAiResponse(eyeAnswer.text, eyeReference);
                if (hasAnyMeasurement(eyeResult.measurements)) {
                    result = eyeResult;
                    reference = eyeReference;
                    answer = eyeAnswer;
                    fellBackToEye = true;
                }
            }
        }

        return res.status(200).json({
            success: true,
            result: {
                ...result,
                referenceType: reference.type,
                referenceMm: reference.type === 'eye' ? EYE_PUPIL_MM : reference.mm,
                declaredLigne: ligne,
                fellBackToEye,
                // The scale came from the eye, so a button block in that reply
                // describes nothing the numbers rest on.
                button: reference.type === 'eye' ? null : result.button,
                model: answer.model
            }
        });
    } catch (error) {
        const status = error?.statusCode || (error?.message?.toLowerCase().includes('token') ? 401 : 500);
        console.error('measure-garment failed:', error.message);
        return res.status(status).json({
            success: false,
            error: status === 401 ? 'Authentication failed' : (error.message || 'Could not measure the garment.')
        });
    }
};
