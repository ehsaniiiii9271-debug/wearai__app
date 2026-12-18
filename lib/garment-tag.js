/**
 * Garment tags.
 *
 * The problem this solves: a brand photographs a model wearing a coat, posts the
 * photo, and the app has no idea how big that coat is or how tall the person
 * wearing it is. There is no ruler, no battery, no A4 sheet in frame, so any
 * "fit" the app renders is guesswork.
 *
 * The fix is to put the numbers *inside the photo*. The seller enters the
 * model's measurements once; the server seals them into a small binary blob and
 * prints it as a QR code in the corner of the image. The blob is encrypted with
 * AES-256-GCM, so:
 *
 *   - a screenshot of the photo carries the measurements with it, with no API
 *     call and no database lookup;
 *   - only a holder of the key can read the blob (a generic QR scanner sees
 *     noise), and only a holder of the key can produce a valid one, because GCM
 *     authenticates as well as encrypts. A single flipped bit fails to open.
 *
 * Payload layout, 16 bytes, all measurements in whole centimetres:
 *
 *   offset  field
 *   0       schema version
 *   1       garment category index
 *   2       size label index
 *   3..6    brand id (uint32, little endian)
 *   7       model height
 *   8       chest
 *   9       waist
 *   10      hip
 *   11      shoulder
 *   12      sleeve
 *   13      inseam
 *   14      thigh
 *   15      neck
 *
 * 16 bytes of payload plus a 16 byte GCM tag plus a 12 byte nonce is 44 bytes,
 * which base64url-encodes to 59 characters -- comfortably inside a QR code that
 * survives being screenshotted off a phone screen.
 */

const crypto = require('crypto');

const SCHEMA_VERSION = 1;

const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'suit', 'shoes', 'accessory'];
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'one-size'];

/** The measured fields, in payload order. Height first, then the girths. */
const MEASUREMENTS = ['height', 'chest', 'waist', 'hip', 'shoulder', 'sleeve', 'inseam', 'thigh', 'neck'];

const PAYLOAD_BYTES = 16;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const BLOB_BYTES = NONCE_BYTES + PAYLOAD_BYTES + TAG_BYTES; // 44

/**
 * The key lives in the environment on the server and is baked into the app so it
 * can open a tag it reads from a screenshot. Anyone with the app binary can in
 * principle extract it; that is the accepted trade-off, because the secret being
 * protected is "can this party mint a tag that looks official", and the blast
 * radius of a leak is a seller mislabelling their own garments.
 */
function keyFromEnv(env = process.env) {
    const raw = String(env.GARMENT_TAG_KEY || '').trim();
    if (!raw) return null;
    const buf = Buffer.from(raw.replace(/^0x/, ''), 'hex');
    if (buf.length !== 32) {
        throw new Error('GARMENT_TAG_KEY must be 64 hex characters (32 bytes) for AES-256-GCM.');
    }
    return buf;
}

/**
 * A seller will not always know every measurement -- a brand may know the chest
 * and the size but not the model's neck. A blank field therefore means "not
 * measured" and stores as 0, rather than blocking the tag. A number that is
 * present but impossible (300 cm) is still refused, because that is a typo
 * rather than an omission.
 */
function clampByte(value, field) {
    if (value === undefined || value === null || value === '') return 0;
    const n = Math.round(Number(value));
    if (!Number.isFinite(n) || n < 0 || n > 255) {
        throw new Error(`${field} must be between 0 and 255 cm, got ${JSON.stringify(value)}.`);
    }
    return n;
}

function indexOf(list, value, field) {
    const i = list.indexOf(String(value));
    if (i < 0) throw new Error(`Unknown ${field} ${JSON.stringify(value)}. Expected one of: ${list.join(', ')}.`);
    return i;
}

/** Serialises a measurement set into the 16 byte payload. */
function encodePayload(tag) {
    const brandId = Number(tag.brandId);
    if (!Number.isInteger(brandId) || brandId < 0 || brandId > 0xffffffff) {
        throw new Error(`brandId must be a uint32, got ${JSON.stringify(tag.brandId)}.`);
    }

    const out = Buffer.alloc(PAYLOAD_BYTES);
    out.writeUInt8(SCHEMA_VERSION, 0);
    out.writeUInt8(indexOf(CATEGORIES, tag.category || 'outerwear', 'category'), 1);
    out.writeUInt8(indexOf(SIZES, tag.size || 'one-size', 'size'), 2);
    out.writeUInt32LE(brandId, 3);
    MEASUREMENTS.forEach((name, i) => {
        out.writeUInt8(clampByte(tag[name], name), 7 + i);
    });
    return out;
}

/** Inverse of encodePayload. */
function decodePayload(payload) {
    if (payload.length !== PAYLOAD_BYTES) {
        throw new Error(`Expected a ${PAYLOAD_BYTES} byte payload, got ${payload.length}.`);
    }
    const version = payload.readUInt8(0);
    if (version !== SCHEMA_VERSION) {
        throw new Error(`Unsupported tag version ${version}; this build understands version ${SCHEMA_VERSION}.`);
    }

    const tag = {
        version,
        category: CATEGORIES[payload.readUInt8(1)] || 'unknown',
        size: SIZES[payload.readUInt8(2)] || 'unknown',
        brandId: payload.readUInt32LE(3)
    };
    MEASUREMENTS.forEach((name, i) => { tag[name] = payload.readUInt8(7 + i); });
    return tag;
}

/**
 * Seals a measurement set into the blob that goes into the QR code.
 *
 * The nonce is random per tag. It must never repeat under one key, so it is
 * generated here rather than derived from the content.
 */
function seal(tag, key) {
    if (!Buffer.isBuffer(key) || key.length !== 32) {
        throw new Error('seal() needs a 32 byte key. Use keyFromEnv() or generate one.');
    }
    const payload = encodePayload(tag);
    const nonce = crypto.randomBytes(NONCE_BYTES);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
    const body = Buffer.concat([cipher.update(payload), cipher.final()]);
    return Buffer.concat([nonce, body, cipher.getAuthTag()]);
}

/**
 * Opens a blob. Throws if it was not produced by a holder of this key, or if a
 * single byte of it was altered in transit.
 */
function open(blob, key) {
    if (!Buffer.isBuffer(key) || key.length !== 32) {
        throw new Error('open() needs a 32 byte key.');
    }
    if (!Buffer.isBuffer(blob) || blob.length !== BLOB_BYTES) {
        throw new Error(`Not a WearAI garment tag: expected ${BLOB_BYTES} bytes, got ${blob && blob.length}.`);
    }

    const nonce = blob.subarray(0, NONCE_BYTES);
    const body = blob.subarray(NONCE_BYTES, BLOB_BYTES - TAG_BYTES);
    const authTag = blob.subarray(BLOB_BYTES - TAG_BYTES);

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, nonce);
    decipher.setAuthTag(authTag);
    const payload = Buffer.concat([decipher.update(body), decipher.final()]);
    return decodePayload(payload);
}

/** The text that actually goes into the QR code. */
function toQrText(blob) {
    return blob.toString('base64url');
}

/** Reads back what toQrText produced. Tolerates the padding some scanners add. */
function fromQrText(text) {
    return Buffer.from(String(text).trim().replace(/=+$/, ''), 'base64url');
}

/** Convenience for a human reading a log or a support ticket. */
function describe(tag) {
    const parts = MEASUREMENTS.filter((m) => tag[m]).map((m) => `${m} ${tag[m]}cm`);
    return `${tag.size} ${tag.category} on a model with ${parts.join(', ')}`;
}

/** Generates a key for a new deployment: `node -e "console.log(require('./lib/garment-tag').generateKey())"`. */
function generateKey() {
    return crypto.randomBytes(32).toString('hex');
}

module.exports = {
    SCHEMA_VERSION,
    CATEGORIES,
    SIZES,
    MEASUREMENTS,
    BLOB_BYTES,
    PAYLOAD_BYTES,
    keyFromEnv,
    encodePayload,
    decodePayload,
    seal,
    open,
    toQrText,
    fromQrText,
    describe,
    generateKey
};
