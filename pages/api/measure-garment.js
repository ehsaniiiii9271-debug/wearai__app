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
 * lib/button-scale.js holds the maths and the prompt; this endpoint is the HTTP
 * skin: authenticate, call Gemini, parse, hand back the numbers *and* the
 * sentence explaining what they rest on.
 *
 * This is a fallback, not a tape measure. A button on a 300px-tall photo is a
 * handful of pixels wide, so the scale error is a few percent. The response
 * carries `confidence` and `explain` for exactly that reason -- show them.
 *
 * Request  { imageBase64, referenceType: 'button' | 'eye', ligne?: number }
 * Response { success, result: { measurements, button, confidence, explain, ... } }
 */

const GEMINI_MODEL = 'gemini-2.0-flash';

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

        const referenceType = body.referenceType === 'eye' ? 'eye' : 'button';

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

        const reference = referenceFrom(referenceType, { ligne });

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

        const geminiResponse = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{
                        parts: [
                            { inline_data: { mime_type: 'image/jpeg', data: clean } },
                            { text: buildPrompt(reference) }
                        ]
                    }],
                    // Measurements, not prose. Keep it cold.
                    generationConfig: { temperature: 0.1, maxOutputTokens: 1024 }
                })
            }
        );

        if (!geminiResponse.ok) {
            const detail = await geminiResponse.text();
            console.error('Gemini rejected the request:', geminiResponse.status, detail.slice(0, 300));
            return res.status(502).json({
                success: false,
                error: `The measuring service returned ${geminiResponse.status}.`
            });
        }

        const payload = await geminiResponse.json();
        const text = payload?.candidates?.[0]?.content?.parts
            ?.map((part) => part.text || '')
            .join('') || '';

        if (!text) {
            return res.status(502).json({ success: false, error: 'The measuring service returned nothing.' });
        }

        const result = parseAiResponse(text, reference);

        return res.status(200).json({
            success: true,
            result: {
                ...result,
                referenceType,
                referenceMm: reference.type === 'eye' ? EYE_PUPIL_MM : reference.mm,
                declaredLigne: ligne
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
