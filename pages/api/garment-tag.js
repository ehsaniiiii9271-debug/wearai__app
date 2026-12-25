/**
 * Mints a garment tag.
 *
 * The seller uploads the photo they are about to post and types the model's
 * measurements. This seals those numbers with lib/garment-tag and prints them
 * as a QR badge in the corner of the picture, so that a screenshot of the post
 * carries the measurements with it.
 *
 * Request  (POST JSON)
 *   { image?: "<data URL or bare base64>", tag: { category, size, height,
 *     chest, waist, hip, shoulder, sleeve, inseam, thigh, neck } }
 *   ?badge=1  ->  return the bare QR badge instead of a tagged photo
 *
 * Response
 *   200  image/png  (binary), with X-WearAI-Tag describing what was written
 *   4xx/5xx  { success: false, error }
 *
 * A Firebase ID token is required. The tag records which brand minted it, and
 * that has to be something the caller cannot choose -- otherwise anyone could
 * mint a tag claiming to belong to someone else's shop. The seller's uid is
 * hashed down to the 32 bits the payload has room for; the uid itself is long
 * and does not belong in a code that strangers can read.
 */

const crypto = require('crypto');
const sharp = require('sharp');
const QRCode = require('qrcode');
const tags = require('../../lib/garment-tag');
const { verifyFirebaseRequest } = require('../../lib/supabase');

// 80px is the measured floor on a 1080px image: it still decodes at 1080,
// after JPEG q75 and at 900px wide; at 720px the try-on reader's 3x upscale
// resolves it. Anything smaller (76px and below) fails at 900px. The badge
// sits 1.5% from the corner and the QR keeps a 2-module quiet zone.
const MAX_WIDTH = 1080;
const BADGE_PX = 80;
const BRAND_LABEL_PX = 17;
const MARGIN_RATIO = 0.015;

// The WearAI wordmark that sits above the QR, drawn as stroked paths instead of
// <text> so the badge does not depend on fonts being installed where the
// function runs.
function brandLabelSvg(width) {
    return Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + BRAND_LABEL_PX + '" viewBox="0 0 96 20">' +
        '<rect width="96" height="20" fill="#ffffff"/>' +
        '<g transform="translate(12,0)" fill="none" stroke="#111111" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M2,4 L5.5,16 L9,7.5 L12.5,16 L16,4"/>' +
        '<path d="M26.4,13.75 A4.5,4.5 0 1 1 27,11.5 L18,11.5"/>' +
        '<circle cx="35" cy="11.5" r="4.5"/>' +
        '<line x1="39.5" y1="7" x2="39.5" y2="16"/>' +
        '<path d="M45,16 L45,7 M45,10.5 Q46,7 50.5,7.2"/>' +
        '<path d="M54,16 L60,4 L66,16 M56.3,12.2 L63.7,12.2"/>' +
        '<line x1="70" y1="4" x2="70" y2="16"/>' +
        '</g></svg>'
    );
}

async function withBrandLabel(qrPng) {
    const label = await sharp(brandLabelSvg(BADGE_PX)).png().toBuffer();
    return sharp({
        create: {
            width: BADGE_PX,
            height: BADGE_PX + BRAND_LABEL_PX,
            channels: 4,
            background: { r: 255, g: 255, b: 255, alpha: 1 }
        }
    }).composite([
        { input: label, top: 0, left: 0 },
        { input: qrPng, top: BRAND_LABEL_PX, left: 0 }
    ]).png().toBuffer();
}

function brandIdFromUid(uid) {
    return crypto.createHash('sha256').update(String(uid)).digest().readUInt32BE(0);
}

function readImage(value) {
    const raw = String(value || '');
    const match = raw.match(/^data:image\/[a-z0-9.+-]+;base64,(.+)$/i);
    const base64 = match ? match[1] : raw.replace(/^data:[^,]+,/, '');
    if (!base64) throw new Error('empty image');
    return Buffer.from(base64, 'base64');
}

function sendPng(res, buffer, tag) {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    // Latin-1 safe: the description is ASCII, but encode it anyway so a future
    // non-English label cannot break the response.
    res.setHeader('X-WearAI-Tag', encodeURIComponent(tags.describe(tag)));
    return res.status(200).send(buffer);
}

async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Use POST.' });
    }

    const key = tags.keyFromEnv();
    if (!key) {
        return res.status(500).json({
            success: false,
            error: 'Garment tags are not switched on for this deployment: GARMENT_TAG_KEY is missing.'
        });
    }

    let seller;
    try {
        seller = await verifyFirebaseRequest(req);
    } catch (error) {
        return res.status(401).json({ success: false, error: 'Sign in to create a garment tag.' });
    }

    const body = req.body || {};
    const input = body.tag || {};

    const category = input.category || 'outerwear';
    const tag = {
        brandId: brandIdFromUid(seller.uid),
        category,
        size: input.size || 'one-size',
        subtype: tags.subtypeFor(category, input.subtype)
    };
    // Only the measurements that belong to this category/subtype are copied
    // into the tag -- a stray chest value on a shoes tag is dropped here and
    // never reaches the QR (encodePayload only writes fieldsFor()).
    tags.fieldsFor(category, tag.subtype).forEach((name) => {
        if (input[name] !== undefined && input[name] !== null && input[name] !== '') {
            tag[name] = input[name];
        }
    });

    // encodePayload owns the rules, so the endpoint and the test suite cannot
    // drift apart: an impossible number is refused in both.
    try {
        tags.encodePayload(tag);
    } catch (error) {
        return res.status(400).json({ success: false, error: error.message });
    }

    if (!tags.MEASUREMENTS.some((name) => tag[name])) {
        return res.status(400).json({
            success: false,
            error: 'Enter at least one measurement, otherwise the tag carries nothing useful.'
        });
    }

    const blob = tags.seal(tag, key);
    // The v2 payload is bitmask-encoded so even a nine-field suit tag stays at
    // 62 characters -- still a version-4 QR at ECC M, same 33 modules and the
    // same 80px badge as v1.
    const qr = await QRCode.toBuffer(tags.toQrText(blob), {
        type: 'png',
        errorCorrectionLevel: 'M',
        margin: 2,
        width: BADGE_PX,
        color: { dark: '#000000ff', light: '#ffffffff' }
    });
    const badge = await withBrandLabel(qr);

    // No photo, or an explicit request for it: hand back the badge on its own so
    // a seller working in Canva or Photoshop can place it themselves.
    if (!body.image || req.query.badge) {
        return sendPng(res, badge, tag);
    }

    let base;
    try {
        base = await sharp(readImage(body.image))
            .rotate() // honour EXIF, or phone photos arrive sideways
            .resize({ width: MAX_WIDTH, withoutEnlargement: true })
            .png()
            .toBuffer();
    } catch (error) {
        return res.status(400).json({ success: false, error: 'That image could not be read. Try a JPEG or PNG.' });
    }

    const meta = await sharp(base).metadata();
    const margin = Math.round(meta.width * MARGIN_RATIO);
    const tagged = await sharp(base)
        .composite([{
            input: badge,
            top: Math.max(0, meta.height - margin - (BADGE_PX + BRAND_LABEL_PX)),
            left: Math.max(0, meta.width - margin - BADGE_PX)
        }])
        .png({ compressionLevel: 9 })
        .toBuffer();

    return sendPng(res, tagged, tag);
}

module.exports = handler;
// A phone photo is a few megabytes once it is base64'd; the default 1mb parser
// limit would reject most of them before the handler ever runs.
module.exports.config = { api: { bodyParser: { sizeLimit: '12mb' } } };
