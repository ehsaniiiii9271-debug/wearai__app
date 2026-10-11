/**
 * Size scanner analysis for the WearAI web app.
 *
 * The Android app calls Gemini directly from the device (GeminiMeasurementService).
 * A public web page cannot do that: the API key would be readable by anyone who
 * opens DevTools. So the identical prompts and model live here instead, behind
 * the same origin, and the key stays in the server environment.
 *
 * Request  (POST JSON)
 *   { imageBase64: string, referenceType: "battery_aa" | "ruler_30cm" | "a4_paper",
 *     mode: "body" | "garment" }
 * Response
 *   { success: true, result: { reference_pixel_length, scale_factor, measurements: {...},
 *                              confidence, note } }
 *   { success: false, error: string }
 */

const GEMINI_MODEL = 'gemini-2.0-flash';

// Mirrors GeminiMeasurementService.buildPrompt / buildGarmentPrompt.
function buildPrompt(referenceType) {
    const refInfo = referenceType === 'ruler_30cm'
        ? 'a standard 30cm ruler (exactly 300mm long and approximately 30mm wide)'
        : referenceType === 'a4_paper'
            ? 'a sheet of A4 paper (exactly 297mm tall and 210mm wide)'
            : 'a standard AA battery (exactly 50.5mm long and 14.5mm wide)';

    return `You are a precise body measurement assistant. In this image there is a person holding ${refInfo} as a size reference.

Your tasks:
1. Find the reference object (battery, ruler or paper) in the image and estimate its pixel length.
2. Calculate the scale factor (pixels to centimeters) using the known real-world size of the reference object.
3. Calculate these body measurements for the person in the image (in centimeters):
   - Height
   - Shoulder width
   - Chest circumference
   - Waist circumference
   - Hip circumference
   - Leg length

Return ONLY a valid JSON object with no extra text before or after it:
{
  "reference_pixel_length": 100.5,
  "scale_factor": 0.05,
  "measurements": {
    "height": 175.0,
    "shoulder": 45.0,
    "chest": 98.0,
    "waist": 82.0,
    "hip": 100.0,
    "leg": 105.0
  },
  "confidence": "high",
  "note": "Measurements calculated successfully using the reference object."
}`;
}

function buildGarmentPrompt(referenceType) {
    const reference = referenceType === 'ruler_30cm'
        ? 'a standard 30cm ruler (exactly 300mm long)'
        : referenceType === 'a4_paper'
            ? 'a sheet of A4 paper (exactly 297mm tall)'
            : 'a standard AA battery (exactly 50.5mm long)';

    return `You are measuring a garment laid flat next to ${reference}. Use the visible reference object to estimate scale.
Estimate the garment's chest circumference from the flat chest width (double the width across the garment at the underarm).
Estimate waist circumference the same way from the garment's waist width. Return centimeters.
Do not estimate a person's body measurements. If the garment or scale cannot be measured reliably, return 0 for that measurement.
Return ONLY valid JSON in this format:
{
  "reference_pixel_length": 100.0,
  "scale_factor": 0.05,
  "measurements": {
    "height": 0,
    "shoulder": 0,
    "chest": 96.0,
    "waist": 84.0,
    "hip": 0,
    "leg": 0
  },
  "confidence": "medium",
  "note": "Garment measurements estimated from the reference object."
}`;
}

function parseAiResponse(responseText) {
    const cleaned = String(responseText || '')
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim();

    // The model occasionally wraps the object in prose; take the outermost braces.
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) {
        throw new Error('AI response was not valid JSON.');
    }

    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    const m = parsed.measurements || {};
    const num = (v) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
    };

    return {
        reference_pixel_length: num(parsed.reference_pixel_length),
        scale_factor: num(parsed.scale_factor),
        measurements: {
            height: num(m.height),
            shoulder: num(m.shoulder),
            chest: num(m.chest),
            waist: num(m.waist),
            hip: num(m.hip),
            leg: num(m.leg)
        },
        confidence: typeof parsed.confidence === 'string' ? parsed.confidence : 'unknown',
        note: typeof parsed.note === 'string' ? parsed.note : ''
    };
}

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Only POST allowed' });
    }

    try {
        const body = req.body || {};
        const rawImage = body.imageBase64 || body.image || '';
        const referenceType = ['battery_aa', 'ruler_30cm', 'a4_paper'].includes(body.referenceType)
            ? body.referenceType
            : 'battery_aa';
        const mode = body.mode === 'garment' ? 'garment' : 'body';

        if (!rawImage) {
            return res.status(200).json({ success: false, error: 'No image was sent.' });
        }

        const apiKey = (process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY') {
            return res.status(200).json({
                success: false,
                error: 'GEMINI_API_KEY is not configured on the server.'
            });
        }

        const clean = String(rawImage).includes('base64,')
            ? String(rawImage).split('base64,')[1]
            : String(rawImage);

        const prompt = mode === 'garment'
            ? buildGarmentPrompt(referenceType)
            : buildPrompt(referenceType);

        const geminiResponse = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{
                        parts: [
                            { inline_data: { mime_type: 'image/jpeg', data: clean } },
                            { text: prompt }
                        ]
                    }]
                })
            }
        );

        const payload = await geminiResponse.json();

        if (!geminiResponse.ok) {
            const detail = payload?.error?.message || JSON.stringify(payload);
            return res.status(200).json({ success: false, error: `Gemini: ${detail}` });
        }

        const parts = payload?.candidates?.[0]?.content?.parts || [];
        const textPart = parts.find((p) => typeof p.text === 'string');
        if (!textPart) {
            return res.status(200).json({
                success: false,
                error: 'The AI returned an empty or invalid response.'
            });
        }

        return res.status(200).json({ success: true, result: parseAiResponse(textPart.text) });
    } catch (error) {
        return res.status(200).json({
            success: false,
            error: `Could not analyze the photo: ${error.message}`
        });
    }
};
