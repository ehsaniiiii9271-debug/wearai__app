const { verifyFirebaseRequest } = require('../../lib/supabase');
const { measureGarment } = require('../../lib/garment-measure');
const { measureBody } = require('../../lib/body-measure');

/**
 * One measurement route for the dashboard: the campaign tab and the scanner
 * both POST /api/measure with a `mode` of "garment" or "body".
 *
 * Only /api/measure-garment existed, so both calls hit a 404 -- the campaign
 * died on its first request and the scanner could not measure anything.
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

        const apiKey = (process.env.avalai || '').trim();
        if (!apiKey) {
            return res.status(503).json({ success: false, error: 'The image service is not configured.' });
        }

        const mode = body.mode === 'body' ? 'body' : 'garment';

        if (mode === 'body') {
            const measured = await measureBody({ imageBase64: rawImage, apiKey });
            if (!measured) {
                return res.status(502).json({ success: false, error: 'Nothing measurable was found in that photo.' });
            }
            // measureBody returns its fields flat; wrap them in `result` so the
            // dashboard reads the same shape as the garment response.
            return res.status(200).json({ success: true, result: measured });
        }

        const referenceType = REFERENCE_TYPES.includes(body.referenceType) ? body.referenceType : 'auto';
        const measured = await measureGarment({ imageBase64: rawImage, referenceType, apiKey });
        if (!measured) {
            return res.status(502).json({ success: false, error: 'Nothing measurable was found in that photo.' });
        }

        return res.status(200).json({
            success: true,
            result: { ...measured.result, model: measured.model }
        });
    } catch (error) {
        const status = error?.statusCode || (error?.message?.toLowerCase().includes('token') ? 401 : 500);
        console.error('measure failed:', error.message);
        return res.status(status).json({
            success: false,
            error: status === 401 ? 'Please sign in again.' : (error.message || 'Could not measure.')
        });
    }
};
