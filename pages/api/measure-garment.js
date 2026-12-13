const { verifyFirebaseRequest } = require('../../lib/supabase');
const { BUTTON_LIGNES } = require('../../lib/button-scale');
const { measureGarment } = require('../../lib/garment-measure');

/**
 * HTTP skin over lib/garment-measure.
 *
 * The try-on route calls the library directly now, because the buyer should not
 * have to press a button before the numbers exist. This endpoint stays for the
 * seller dashboard and for anything that wants the measurements on their own.
 *
 * Request  { imageBase64, referenceType?, ligne? }
 * Response { success, result: { measurements, referenceType, confidence, note, ... } }
 */

const REFERENCE_TYPES = ['auto', 'button', 'eye', 'battery_aa', 'ruler_30cm', 'a4_paper'];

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

        // Default is 'auto': look at the photo, prefer a ruler/battery/A4, fall
        // back to a button or the model's eye. The caller does not have to know
        // what is in their own picture.
        const referenceType = REFERENCE_TYPES.includes(body.referenceType) ? body.referenceType : 'auto';

        const ligne = body.ligne === undefined || body.ligne === null || body.ligne === ''
            ? null
            : Number(body.ligne);
        if (ligne !== null && !BUTTON_LIGNES.includes(ligne)) {
            return res.status(400).json({
                success: false,
                error: `Unknown button size ${body.ligne}L. Standard sizes are: ${BUTTON_LIGNES.map((l) => l + 'L').join(', ')}.`
            });
        }

        // Same AvalAI key the render uses. Gemini was the old transport and had
        // no credit on this account.
        const apiKey = (process.env.avalai || '').trim();
        if (!apiKey) {
            return res.status(503).json({
                success: false,
                error: 'The image service is not configured.'
            });
        }

        const measured = await measureGarment({ imageBase64: rawImage, referenceType, ligne, apiKey });
        if (!measured) {
            return res.status(502).json({
                success: false,
                error: 'Nothing measurable was found in that photo.'
            });
        }

        return res.status(200).json({
            success: true,
            result: { ...measured.result, model: measured.model }
        });
    } catch (error) {
        const status = error?.statusCode || (error?.message?.toLowerCase().includes('token') ? 401 : 500);
        console.error('measure-garment failed:', error.message);
        return res.status(status).json({
            success: false,
            error: error.message || 'Could not measure the garment.'
        });
    }
};
