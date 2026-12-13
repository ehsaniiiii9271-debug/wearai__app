/**
 * Measuring the PERSON, automatically, from their own photo.
 *
 * The body fields on the try-on screen are optional, and almost nobody fills
 * them in -- so the fit was being decided from the garment alone. This reads the
 * person's measurements straight off the photo they already uploaded.
 *
 * Scale references, in the order they are trusted:
 *   30 cm ruler, AA battery, A4 sheet, a smartphone, a door frame or floor tile,
 *   and last the person's own pupil. A mirror selfie almost always contains a
 *   phone, which is why it is on the list.
 *
 * What this is NOT: a tape measure. A photo has perspective, clothing hides the
 * waist, and a phone's size depends on the model. `confidence` and `note` are
 * returned for exactly that reason, and the caller must not present the numbers
 * as exact.
 *
 * The transport is lib/vision-ask (AvalAI). It used to be Gemini, which had no
 * credit on this account, so this whole module was quietly doing nothing.
 */

const { askVisionJson } = require('./vision-ask');

/** The fields the try-on comparison can use, same names as the garment side. */
const BODY_FIELDS = ['chest', 'waist', 'hip', 'shoulder', 'sleeve', 'inseam', 'neck'];

function buildBodyPrompt() {
    return `You are measuring a real person's body from a photograph, for a virtual try-on system.

STEP 1 -- Find a scale reference. Use the most reliable one actually visible, in this order:
- a 30 cm ruler, which is exactly 300 mm long
- an AA battery, which is exactly 50.5 mm long
- a sheet of A4 paper, which is exactly 297 mm by 210 mm
- a smartphone: if you can identify the model, use its published height and width; if you cannot, assume about 150 mm tall and 72 mm wide and say so in the note
- a standard door frame, about 2000 mm high, or a 300 mm floor tile, if clearly in frame and not heavily distorted by perspective
- the person's own pupil: an adult pupil is about 11.7 mm across
If none of these is visible but the whole body is in frame, estimate from body proportions and set confidence to "low".

STEP 2 -- Using that scale, measure the PERSON (not their clothing):
   - height: head to feet in centimetres
   - chest: chest circumference at the fullest point
   - waist: waist circumference at the narrowest point above the hips
   - hip: hip circumference at the fullest point
   - shoulder: shoulder-to-shoulder width, seam to seam position
   - sleeve: shoulder to wrist along the outside of the arm
   - inseam: crotch to ankle on the inside of the leg
   - neck: neck circumference

Rules:
- Clothing, poses and camera angle distort these. Where a measurement cannot be supported, report 0. Never invent a plausible number.
- A mirror selfie is shot from chest height and slightly above, which lengthens the legs and shortens the torso. Allow for it and mention it in the note.
- Return round centimetres.

Return ONLY a valid JSON object, with no text before or after it:
{
  "reference_used": "smartphone (iPhone 14, 146.7 mm)",
  "scale_confidence": "medium",
  "measurements": {
    "height": 178,
    "chest": 104,
    "waist": 92,
    "hip": 102,
    "shoulder": 46,
    "sleeve": 62,
    "inseam": 80,
    "neck": 39
  },
  "confidence": "medium",
  "note": "One sentence on what the numbers rest on and what is uncertain."
}`;
}

async function askVision(apiKey, imageBase64, promptText) {
    const answer = await askVisionJson({ apiKey, prompt: promptText, imageBase64, maxTokens: 2048 });
    if (!answer) return null;
    return { text: answer.text, model: answer.model };
}

function stripDataUrl(value) {
    const raw = String(value || '');
    return raw.includes('base64,') ? raw.split('base64,')[1] : raw;
}

function parseJson(text) {
    const cleaned = String(text || '').replace(/```json/gi, '').replace(/```/g, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    try {
        return JSON.parse(cleaned.slice(start, end + 1));
    } catch (error) {
        return null;
    }
}

/**
 * @returns {Promise<null|{measurements: object, confidence: string, note: string, model: string}>}
 *   null when nothing usable came back. Never throws for a bad answer -- a
 *   try-on without body numbers is still a try-on.
 */
async function measureBody({ imageBase64, apiKey }) {
    const clean = stripDataUrl(imageBase64);
    if (!clean || !apiKey) return null;

    const answer = await askVision(apiKey, clean, buildBodyPrompt());
    if (!answer) return null;

    const parsed = parseJson(answer.text);
    if (!parsed || !parsed.measurements) return null;

    const measurements = {};
    BODY_FIELDS.concat(['height', 'arm', 'thigh', 'calf']).forEach((field) => {
        const value = Number(parsed.measurements[field]);
        // Drop anything outside human range: a hallucinated 900 cm chest would
        // poison the fit comparison rather than improve it.
        if (Number.isFinite(value) && value > 0 && value <= 255) {
            measurements[field] = Math.round(value);
        }
    });

    if (!Object.keys(measurements).length) return null;

    return {
        measurements,
        confidence: ['high', 'medium', 'low'].includes(parsed.confidence) ? parsed.confidence : 'low',
        note: typeof parsed.note === 'string' ? parsed.note : '',
        reference: typeof parsed.reference_used === 'string' ? parsed.reference_used : '',
        model: answer.model
    };
}

module.exports = { measureBody, BODY_FIELDS };
