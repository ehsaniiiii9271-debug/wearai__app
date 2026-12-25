/**
 * Reads a WearAI garment tag out of an uploaded photo.
 *
 * The try-on screen calls this right after the buyer adds a clothing photo:
 * if the photo carries a QR badge, the app learns the garment category (and
 * sub-type) and shows the matching measurement tab. The same logic lives in
 * pages/api/tryon.js, where the tag is read again for the actual fit numbers.
 *
 * Request  (POST JSON)  { image: "<data URL or bare base64>" }
 * Response 200          { success: true, tag: { category, subtype, size, ... } | null }
 */

const jsQR = require('jsqr');
const sharp = require('sharp');
const tags = require('../../lib/garment-tag');
const { verifyFirebaseRequest } = require('../../lib/supabase');

async function readGarmentTag(image) {
    try {
        const key = tags.keyFromEnv();
        if (!key) return null;

        const raw = String(image || '');
        const match = raw.match(/^data:image\/[a-z0-9.+-]+;base64,(.+)$/i);
        if (!match) return null;

        const buffer = Buffer.from(match[1], 'base64');
        const attempts = [];
        const meta = await sharp(buffer).metadata();
        if (meta.width) {
            attempts.push(buffer);
            if (meta.width > 1400) {
                attempts.push(await sharp(buffer).resize({ width: 1000, withoutEnlargement: true }).toBuffer());
            } else if (meta.width < 900) {
                attempts.push(await sharp(buffer).resize({ width: meta.width * 3 }).toBuffer());
            }
        }

        for (const candidate of attempts) {
            const { data, info } = await sharp(candidate)
                .rotate()
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true });

            const pixels = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
            const qr = jsQR(pixels, info.width, info.height);
            if (!qr || !qr.data) continue;

            const tag = tags.open(tags.fromQrText(qr.data), key);
            const measurements = {};
            tags.MEASUREMENTS.forEach((name) => {
                const v = Number(tag[name]);
                if (v > 0) measurements[name] = v;
            });
            if (!Object.keys(measurements).length) continue;
            return Object.assign({}, tag, { measurements });
        }
        return null;
    } catch (error) {
        return null;
    }
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method not allowed' });

    try {
        await verifyFirebaseRequest(req);
    } catch (error) {
        return res.status(401).json({ success: false, error: 'Please sign in again.' });
    }

    const image = req.body && req.body.image;
    if (!image) return res.status(400).json({ success: false, error: 'image is required' });

    const tag = await readGarmentTag(image);
    if (!tag) return res.status(200).json({ success: true, tag: null });

    return res.status(200).json({
        success: true,
        tag: {
            category: tag.category,
            subtype: tag.subtype || '',
            size: tag.size,
            measurements: tag.measurements
        }
    });
};

module.exports.config = { api: { bodyParser: { sizeLimit: '12mb' } } };
