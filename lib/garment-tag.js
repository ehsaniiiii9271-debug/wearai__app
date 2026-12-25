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
 * Payload layout, version 1 (16 bytes, kept only for reading old tags):
 *
 *   offset  field
 *   0       schema version (1)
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
 * Payload layout, version 2 (variable length):
 *
 *   0       schema version (2)
 *   1       garment category index (same CATEGORIES order as v1)
 *   2       size index (bits 0-2) | subtype index << 3 (bits 3-5)
 *   3..6    brand id (uint32, little endian)
 *   7..     presence bitmask, ceil(fields/8) bytes, then the values of the
 *           present fields in the category's field order, one byte each.
 *
 * Only the fields that belong to the category/subtype are ever written, and a
 * field that was left blank is simply not present. A full outerwear tag is
 * 7 + 1 + 8 = 16 bytes of payload -- the same 44 byte blob (59 QR characters)
 * as v1 -- and even a nine-field suit tag stays at 62 characters, which is
 * still a version-4 QR at ECC M, so the 80px badge keeps working.
 */

const crypto = require('crypto');

const LEGACY_VERSION = 1;
const SCHEMA_VERSION = 2;

// Order is part of the v1 payload format: never reorder, only append.
const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'suit', 'shoes', 'accessory'];
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'one-size'];

// Field ids. 0..8 are the v1 measurements in their v1 order; everything after
// that was added with schema 2 (append only).
const MEASUREMENTS = [
    'height', 'chest', 'waist', 'hip', 'shoulder', 'sleeve', 'inseam', 'thigh', 'neck',
    'arm', 'outseam', 'skirtLength', 'footLength', 'footWidth', 'shoeSize',
    'head', 'wrist', 'bagWidth', 'bagHeight', 'bagDepth', 'scarfLength', 'scarfWidth',
    'torsoLength'
];

const FIELD_IDS = Object.fromEntries(MEASUREMENTS.map((name, i) => [name, i]));

// Sub-types only exist where a category really needs them. Index 0 is always
// "none" so a tag without a sub-type still encodes deterministically.
const SUBTYPES = {
    bottom: ['', 'trousers', 'skirt'],
    accessory: ['', 'hat', 'belt', 'bag', 'scarf', 'necklace', 'bracelet', 'other']
};

// Which measurements belong to which garment. A flat array for single-shape
// categories, a map keyed by subtype for bottom / accessory.
const CATEGORY_FIELDS = {
    outerwear: ['height', 'chest', 'waist', 'hip', 'shoulder', 'sleeve', 'arm', 'neck'],
    top: ['height', 'chest', 'waist', 'shoulder', 'sleeve', 'arm', 'neck'],
    bottom: {
        trousers: ['height', 'waist', 'hip', 'thigh', 'inseam', 'outseam'],
        skirt: ['height', 'waist', 'hip', 'skirtLength']
    },
    dress: ['height', 'chest', 'waist', 'hip', 'shoulder', 'sleeve', 'neck'],
    suit: ['height', 'chest', 'waist', 'hip', 'shoulder', 'sleeve', 'thigh', 'inseam', 'neck'],
    shoes: ['footLength', 'footWidth', 'shoeSize'],
    accessory: {
        hat: ['head'],
        belt: ['waist'],
        bag: ['bagWidth', 'bagHeight', 'bagDepth'],
        scarf: ['scarfLength', 'scarfWidth'],
        necklace: ['neck'],
        bracelet: ['wrist'],
        other: ['scarfLength', 'scarfWidth']
    }
};

// Default subtype when the caller did not name one.
const DEFAULT_SUBTYPE = { bottom: 'trousers', accessory: 'other' };

const PAYLOAD_BYTES_V1 = 16;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const BLOB_BYTES = NONCE_BYTES + PAYLOAD_BYTES_V1 + TAG_BYTES; // 44 (v1)
const MAX_PAYLOAD_BYTES = 8 + MEASUREMENTS.length * 2;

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

/** The canonical subtype for a category, or '' when the category has none. */
function subtypeFor(category, subtype) {
    const list = SUBTYPES[category];
    if (!list) return '';
    const wanted = String(subtype || '').toLowerCase();
    if (wanted && list.includes(wanted)) return wanted;
    return DEFAULT_SUBTYPE[category] || '';
}

/** The measurement fields a garment of this category/subtype carries. */
function fieldsFor(category, subtype) {
    const spec = CATEGORY_FIELDS[category];
    if (!spec) return [];
    if (Array.isArray(spec)) return spec.slice();
    const key = subtypeFor(category, subtype);
    return (spec[key] || []).slice();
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
        throw new Error(`${field} must be between 0 and 255, got ${JSON.stringify(value)}.`);
    }
    return n;
}

function indexOf(list, value, field) {
    const i = list.indexOf(String(value));
    if (i < 0) throw new Error(`Unknown ${field} ${JSON.stringify(value)}. Expected one of: ${list.join(', ')}.`);
    return i;
}

function brandIdOf(tag) {
    const brandId = Number(tag.brandId);
    if (!Number.isInteger(brandId) || brandId < 0 || brandId > 0xffffffff) {
        throw new Error(`brandId must be a uint32, got ${JSON.stringify(tag.brandId)}.`);
    }
    return brandId;
}

/** Serialises a measurement set into the version 2 payload. */
function encodePayload(tag) {
    const brandId = brandIdOf(tag);
    const category = String(tag.category || 'outerwear');
    const catIdx = indexOf(CATEGORIES, category, 'category');
    const sizeIdx = indexOf(SIZES, tag.size || 'one-size', 'size');
    const subtype = subtypeFor(category, tag.subtype);
    const subList = SUBTYPES[category] || [''];
    const subIdx = Math.max(0, subList.indexOf(subtype));

    const fields = fieldsFor(category, subtype);
    const maskBytes = Math.ceil(fields.length / 8);
    const mask = Buffer.alloc(maskBytes);
    const values = [];
    fields.forEach((name, i) => {
        const v = clampByte(tag[name], name);
        if (v > 0) {
            mask[i >> 3] |= (1 << (i & 7));
            values.push(v);
        }
    });

    const out = Buffer.alloc(7 + maskBytes + values.length);
    out.writeUInt8(SCHEMA_VERSION, 0);
    out.writeUInt8(catIdx, 1);
    out.writeUInt8((sizeIdx & 7) | ((subIdx & 7) << 3), 2);
    out.writeUInt32LE(brandId, 3);
    mask.copy(out, 7);
    values.forEach((v, i) => out.writeUInt8(v, 7 + maskBytes + i));
    return out;
}

/** Version 1 payload: fixed 16 bytes, nine measurements at fixed offsets. */
function decodeV1(payload) {
    if (payload.length !== PAYLOAD_BYTES_V1) {
        throw new Error(`Expected a ${PAYLOAD_BYTES_V1} byte payload, got ${payload.length}.`);
    }
    const tag = {
        version: LEGACY_VERSION,
        category: CATEGORIES[payload.readUInt8(1)] || 'unknown',
        size: SIZES[payload.readUInt8(2)] || 'unknown',
        subtype: '',
        brandId: payload.readUInt32LE(3)
    };
    MEASUREMENTS.slice(0, 9).forEach((name, i) => { tag[name] = payload.readUInt8(7 + i); });
    return tag;
}

/** Version 2 payload: header + presence bitmask + values. */
function decodeV2(payload) {
    if (payload.length < 8) {
        throw new Error(`Malformed v2 payload (${payload.length} bytes).`);
    }
    const category = CATEGORIES[payload.readUInt8(1)] || 'unknown';
    const packed = payload.readUInt8(2);
    const size = SIZES[packed & 7] || 'unknown';
    const subList = SUBTYPES[category] || [''];
    const subtype = subtypeFor(category, subList[(packed >> 3) & 7] || '');
    const fields = fieldsFor(category, subtype);
    const maskBytes = Math.ceil(fields.length / 8);
    if (payload.length < 7 + maskBytes) {
        throw new Error(`Malformed v2 payload (${payload.length} bytes).`);
    }
    const tag = {
        version: SCHEMA_VERSION,
        category,
        size,
        subtype,
        brandId: payload.readUInt32LE(3)
    };
    let off = 7 + maskBytes;
    fields.forEach((name, i) => {
        if (payload[7 + (i >> 3)] & (1 << (i & 7))) {
            if (off >= payload.length) throw new Error('Malformed v2 payload: truncated values.');
            tag[name] = payload[off++];
        }
    });
    return tag;
}

/** Inverse of encodePayload. Understands both schema versions. */
function decodePayload(payload) {
    if (!Buffer.isBuffer(payload) || payload.length < 1) {
        throw new Error('Empty tag payload.');
    }
    const version = payload.readUInt8(0);
    if (version === LEGACY_VERSION) return decodeV1(payload);
    if (version === SCHEMA_VERSION) return decodeV2(payload);
    throw new Error(`Unsupported tag version ${version}; this build understands versions ${LEGACY_VERSION} and ${SCHEMA_VERSION}.`);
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
 * single byte of it was altered in transit. Accepts v1 (44 byte) and v2 blobs.
 */
function open(blob, key) {
    if (!Buffer.isBuffer(key) || key.length !== 32) {
        throw new Error('open() needs a 32 byte key.');
    }
    const minBytes = NONCE_BYTES + 8 + TAG_BYTES;
    const maxBytes = NONCE_BYTES + MAX_PAYLOAD_BYTES + TAG_BYTES;
    if (!Buffer.isBuffer(blob) || blob.length < minBytes || blob.length > maxBytes) {
        throw new Error(`Not a WearAI garment tag: unexpected size ${blob && blob.length}.`);
    }

    const nonce = blob.subarray(0, NONCE_BYTES);
    const body = blob.subarray(NONCE_BYTES, blob.length - TAG_BYTES);
    const authTag = blob.subarray(blob.length - TAG_BYTES);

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
    const kind = tag.subtype ? `${tag.subtype} ${tag.category}` : tag.category;
    return `${tag.size} ${kind} on a model with ${parts.join(', ')}`;
}

/** Generates a key for a new deployment: `node -e "console.log(require('./lib/garment-tag').generateKey())"`. */
function generateKey() {
    return crypto.randomBytes(32).toString('hex');
}

module.exports = {
    SCHEMA_VERSION,
    LEGACY_VERSION,
    CATEGORIES,
    SIZES,
    MEASUREMENTS,
    FIELD_IDS,
    SUBTYPES,
    CATEGORY_FIELDS,
    BLOB_BYTES,
    PAYLOAD_BYTES: PAYLOAD_BYTES_V1,
    keyFromEnv,
    subtypeFor,
    fieldsFor,
    encodePayload,
    decodePayload,
    seal,
    open,
    toQrText,
    fromQrText,
    describe,
    generateKey
};
