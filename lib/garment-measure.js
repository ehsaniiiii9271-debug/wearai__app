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
const { askVisionJson } = require('./vision-ask');

// The transport is shared with the body measurement: one vision call, one
// place to change the model.
async function askVision(apiKey, imageBase64, reference) {
    const answer = await askVisionJson({ apiKey, prompt: buildPrompt(reference), imageBase64 });
    if (!answer) return null;
    return { text: answer.text, model: answer.model, finishReason: null };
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
    if (!apiKey) throw new Error('The image service is not configured on the server.');

    let reference = referenceFrom(referenceType, { ligne });
    const answer = await askVision(apiKey, clean, reference);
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
        const eyeAnswer = await askVision(apiKey, clean, eyeReference);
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

module.exports = { measureGarment };
