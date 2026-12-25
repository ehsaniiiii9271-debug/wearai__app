import sharp from 'sharp';
import jsQR from 'jsqr';
import garmentTags from '../../lib/garment-tag';
import { admin, verifyFirebaseRequest } from '../../lib/supabase';
import { isAdminUser } from '../../lib/admin';
import wavespeedTryOn from '../../lib/tryon-wavespeed';
import { measureGarment } from '../../lib/garment-measure';
import { measureBody } from '../../lib/body-measure';

/**
 * Virtual try-on via AvalAI (OpenAI-SDK compatible).
 *
 * VERIFIED LIVE against api.avalai.ir on 2026-11-07 with gpt-image-2.5-sunburst:
 *   - POST /v1/images/edits with a JSON body (images:[{image_url:...}]) returns
 *     HTTP 400 "invalid_request" for every variant we tried (JPEG, PNG,
 *     singular `image`, array `images`, with/without format params).
 *   - The SAME call as multipart/form-data returns HTTP 200. So this route uses
 *     multipart with `image[]` file parts, even though the docs say JSON works.
 *   - The response comes back as data[0].url (a signed download URL), NOT
 *     b64_json, and `output_format=webp` is silently ignored: the file is PNG.
 *     We therefore transcode to WebP here with `sharp` before replying.
 *
 * The request/response contract is unchanged from the WaveSpeed version, so
 * the shipped Android APK and the web app keep working:
 *   request  { userPhotoBase64, clothingPhotosBase64: [string], prompt? }
 *   response { success, imageBase64, resultUrl, imageMime, freeUsesRemaining }
 *
 * Money and cost live on this side of the wire. Nothing in req.body can change
 * the model, resolution, quality, count or output format, and the credit is
 * only written after the image bytes are actually in hand.
 */

/* -------------------------------------------------------------------------- */
/* 1. Provider                                                                 */
/* -------------------------------------------------------------------------- */

const AVALAI_BASE_URL = 'https://api.avalai.ir/v1';
const AVALAI_EDITS_URL = `${AVALAI_BASE_URL}/images/edits`;
const UPLOAD_FIELD = 'image[]'; // confirmed live: accepts 2+ reference photos

// The model is configuration, not code. Set TRYON_MODEL in Vercel to switch
// models without touching this file.
//
// 2.5-sunburst is what the account's package actually covers. 2.6-sunburst is
// newer and better, but it sits on a higher tier and answers 403 until that
// tier is paid for -- so the default follows the invoice, not the changelog.
const MODEL = (process.env.TRYON_MODEL || 'gpt-image-2.5-sunburst').trim();

// If the primary model rejects the request (an unknown parameter, a model the
// account cannot reach), retry once on this one rather than failing the user.
const FALLBACK_MODEL = (process.env.TRYON_FALLBACK_MODEL || 'gpt-image-2.5-flare').trim();

// AvalAI documents that non-OpenAI models reject OpenAI-only fields: muse-image
// accepts only model/prompt/n, and the FLUX family takes its own parameters.
// Sending size/quality to a CF model is the most likely cause of a 400 here.
function isOpenAiImageModel(model) {
    return /^gpt-image/i.test(String(model || ''));
}

/* -------------------------------------------------------------------------- */
/* 2. Cost control -- server-side only, never read from the client              */
/* -------------------------------------------------------------------------- */

const IMAGE_SIZE = '1024x1024'; // no 4K: output tokens scale with resolution
// Measured live 2026-11-07 (estimated_cost.unit, USD per image):
//   quality=low    -> 196 output tokens -> $0.00645  (0.645 cents)
//   quality=medium -> 1756 output tokens -> $0.05330 (5.33 cents)
// `medium` is currently billed at the `high` tier by this route. Switching to
// `low` cuts the AI bill ~8x; verify try-on detail quality on real photos first.
const IMAGE_QUALITY = 'medium'; // low/medium only; never high/xhigh/max
const IMAGE_COUNT = 1;
const OUTPUT_FORMAT = 'webp'; // enforced locally with sharp (provider ignores it)
const OUTPUT_COMPRESSION = 80;
const FREE_USES_PER_CODE = 10; // mirrors FREE_USES_PER_CODE in redeem-code.js

/* -------------------------------------------------------------------------- */
/* 3. Rate limits / serverless time budget                                      */
/* -------------------------------------------------------------------------- */

const RETRYABLE_STATUS = new Set([429, 503]);
const MAX_RETRIES = 4; // 5 attempts total: 2s, 4s, 8s, 16s (+ jitter)
const BASE_BACKOFF_MS = 2000;
const MAX_BACKOFF_MS = 16000;
const JITTER_MS = 750;
const RETRY_BUDGET_MS = 38000; // never let backoff eat the whole invocation
// Sunburst took 46s in the live test. A single attempt therefore needs nearly
// the whole 60s function; the retry ladder only helps when 429s arrive fast.
const ATTEMPT_TIMEOUT_MS = 55000;
const FUNCTION_DEADLINE_MS = 58000; // leave ~2s to serialize and send the reply
const MIN_ATTEMPT_BUDGET_MS = 12000;

/* -------------------------------------------------------------------------- */
/* 4. Input limits                                                             */
/* -------------------------------------------------------------------------- */

const MAX_INPUT_IMAGES = 6; // 1 person + the app's 5 garments
const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 12 * 1024 * 1024;
const MAX_PROMPT_CHARS = 1200;

// Next.js 16 Pages Router reads BOTH of these statically. `maxDuration` is the
// Vercel function limit; `config.api.bodyParser` raises the 1 MB default so a
// person photo + five JPEG garments actually fit in the JSON body.
export const maxDuration = 60;
export const config = {
    maxDuration: 60,
    api: { bodyParser: { sizeLimit: '8mb' } }
};

// The old wording forced "full-length sleeves and full-length trousers", which
// stopped trousers from becoming shorts but also turned every t-shirt into a
// long-sleeve top and every pair of shorts into jeans. Reproduce what the
// garment photo shows, in both directions.
const DEFAULT_PROMPT =
    'Dress the person in the garments shown in the garment photos: same colour, print, fabric, ' +
    'design, sleeve length and hem length. A short-sleeve top stays short-sleeved and a ' +
    'long-sleeve top stays long-sleeved; shorts stay shorts and stop above the knee; ' +
    'full-length trousers reach the ankles. Never lengthen, shorten, crop or change the design ' +
    'of any garment. The FIT (how tight or loose the garment sits) follows the body ' +
    'measurements given below, not how it looks on the model in the garment photo. Keep the ' +
    'person\'s face, hair, body position, pose, hands, background and camera angle exactly as ' +
    'in the first image. Only the clothing changes.';

class ApiError extends Error {
    constructor(status, code, message, detail) {
        super(message);
        this.status = status;
        this.code = code;
        // Upstream HTTP status, when there is one. A bare 401 and a 403 that
        // means "this model is above your access level" look identical to the
        // user, and guessing between them costs a deploy each time.
        this.detail = detail;
    }
}

/**
 * A 403 says "not this model" and nothing else, so ask the account what it can
 * actually reach. Runs only on a refusal, and only to make the error
 * actionable: a list of working model ids beats "raise your access level".
 */
async function allowedImageModels(key) {
    try {
        const res = await fetch(`${AVALAI_BASE_URL}/models`, {
            headers: { Authorization: `Bearer ${key}` },
            signal: AbortSignal.timeout(8000)
        });
        if (!res.ok) return [];
        const payload = await res.json();
        const list = Array.isArray(payload && payload.data) ? payload.data : [];
        return list
            .map((m) => String((m && m.id) || ''))
            .filter((id) => /image|flux|dall|stable|sd[-_]?xl|imagen|klein|muse/i.test(id))
            .slice(0, 8);
    } catch (error) {
        return [];
    }
}

/**
 * AvalAI explains a refusal in its response body and we were throwing that away,
 * which left "403" as the whole story. Pull the one human sentence out of it.
 * Only the message field is read -- never the request echoed back.
 */
function upstreamReason(raw) {
    try {
        const parsed = JSON.parse(raw);
        const err = parsed && parsed.error;
        const message = (err && typeof err === 'object' ? err.message : err) || (parsed && parsed.message);
        if (typeof message === 'string' && message.trim()) return message.trim().slice(0, 240);
    } catch (error) {
        // not JSON
    }
    return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 160);
}

/**
 * AvalAI answers 401 for a bad key and 403 for something the account is not
 * allowed to do. Both used to read "The image service is not configured
 * correctly", which is a sentence that helps nobody. Now the message says which
 * status it was, what the account can reach, and what AvalAI actually said.
 */
function keyProblemMessage(status, model, allowedModels, raw) {
    const which = model ? ` ${model}` : ' this model';
    const reason = raw ? upstreamReason(raw) : '';
    const said = reason ? ` AvalAI said: "${reason}".` : '';

    if (status === 403) {
        const base = `AvalAI refused${which} for your account (403).${said}`;
        if (allowedModels && allowedModels.length) {
            return `${base} The key lists these image models: ${allowedModels.join(', ')} -- but the ` +
                'listing is only a catalogue, it does not prove the account may use them.';
        }
        return `${base} No image models are listed for this key at all.`;
    }

    const rawKey = String(process.env.avalai || '');
    const key = rawKey.trim();
    const problems = [];
    if (key.length !== rawKey.length) problems.push('it has a leading or trailing space');
    if (/^["'`]|["'`]$/.test(key)) problems.push('it is wrapped in quotes');
    if (/\s/.test(key)) problems.push('it contains a space or line break');
    if (key.length < 20) problems.push(`it is only ${key.length} characters long`);

    const alsoSaid = said ? ` AvalAI said: "${reason}".` : '';
    if (problems.length) {
        return `AvalAI rejected the key (401): ${problems.join(', ')}.${alsoSaid} Fix it in Vercel and redeploy.`;
    }
    return 'AvalAI rejected the key (401).' + alsoSaid +
        ' Copy it again from chat.avalai.ir/platform and paste it into Vercel with no quotes and no spaces.';
}
function apiKey() {
    // Deliberately lowercase, matching the name in Vercel. No fallback to an
    // uppercase alias: a missing key must fail loudly, not silently pick up a
    // different (possibly someone else's) credential.
    return String(process.env.avalai || '').trim();
}

/**
 * Reads a WearAI garment tag (lib/garment-tag) out of a garment photo.
 *
 * A seller can print the garment's measurements into the corner of the photo
 * as an encrypted QR badge. When the buyer uploads that photo -- or a
 * screenshot of it -- the numbers travel with the image, no ruler needed.
 *
 * Returns { ...tag, measurements } or null when the photo carries no tag (or
 * carries one sealed with another key). Any failure returns null so the
 * caller falls through to the existing ruler/A4/battery measurement.
 */
async function readGarmentTag(image) {
    try {
        const key = garmentTags.keyFromEnv();
        if (!key) return null;

        const raw = String(image || '');
        const match = raw.match(/^data:image\/[a-z0-9.+-]+;base64,(.+)$/i);
        if (!match) return null; // remote URL: not fetched here

        const buffer = Buffer.from(match[1], 'base64');

        // Try the photo as-is first; a large upload gets a second pass at a
        // smaller size, where the badge's modules are closer to 1:1 pixels.
        const attempts = [];
        const meta = await sharp(buffer).metadata();
        if (meta.width) {
            attempts.push(buffer);
            if (meta.width > 1400) {
                attempts.push(await sharp(buffer).resize({ width: 1000, withoutEnlargement: true }).toBuffer());
            } else if (meta.width < 900) {
                // A tight screenshot or a downscaled upload: jsqr wants about
                // 2-3 px per module, so give it a 3x copy to look at.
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

            const tag = garmentTags.open(garmentTags.fromQrText(qr.data), key);
            const measurements = {};
            garmentTags.MEASUREMENTS.forEach((name) => {
                const v = Number(tag[name]);
                if (v > 0) measurements[name] = v;
            });
            if (!Object.keys(measurements).length) continue;

            return Object.assign({}, tag, { measurements });
        }
        return null;
    } catch (error) {
        // Not a tagged photo, or a tag sealed with a different key.
        return null;
    }
}

function asImageUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    // Preserve URLs and data URLs byte-for-byte. Wrapping either in a fake
    // base64 data URL is what made the old provider reject reference photos.
    if (/^https?:\/\//i.test(raw) || raw.startsWith('data:')) return raw;
    // Both clients send bare JPEG base64 (Android: quality 80, web: quality 80).
    return `data:image/jpeg;base64,${raw}`;
}

function validateImages(images) {
    for (const image of images) {
        if (!image.startsWith('data:')) continue; // remote URL is fetched later
        if (!/^data:image\//i.test(image)) {
            throw new ApiError(400, 'BAD_IMAGE', 'One of the photos is not an image.');
        }
        const comma = image.indexOf(',');
        if (comma < 0) throw new ApiError(400, 'BAD_IMAGE', 'One of the photos is malformed.');
        const bytes = Math.floor(((image.length - comma - 1) * 3) / 4);
        if (bytes > MAX_IMAGE_BYTES) {
            throw new ApiError(413, 'IMAGE_TOO_LARGE', 'One of the photos is too large. Please retake it.');
        }
    }
}

function buildPrompt(clientPrompt, garmentCount) {
    const instruction = typeof clientPrompt === 'string' && clientPrompt.trim()
        ? clientPrompt.trim().slice(0, MAX_PROMPT_CHARS)
        : DEFAULT_PROMPT;
    // The model sees a numbered pile of images and needs telling which is
    // which; without this it will happily dress the garment in the person.
    const order = garmentCount > 1
        ? `Images 2 to ${garmentCount + 1} are the garments.`
        : 'Image 2 is the garment.';
    return `Image 1 is the person. ${order} ${instruction}`;
}

/* -------------------------------------------------------------------------- */
/* 3b. Fit -- compare the body against the garment, do not just state numbers  */
/* -------------------------------------------------------------------------- */

// Only these are compared. `height` is not a fit dimension and `neck` is too
// noisy from a photo to argue about.
// These must cover every field the app collects. arm/thigh/calf were missing,
// so those inputs were dropped before the prompt was built and changing them
// produced the same image.
const FIT_FIELDS = ['chest', 'waist', 'hip', 'shoulder', 'sleeve', 'inseam', 'arm', 'thigh', 'calf'];

const FIT_LABELS = {
    chest: 'chest', waist: 'waist', hip: 'hip',
    shoulder: 'shoulders', sleeve: 'sleeve', inseam: 'inside leg',
    arm: 'arm', thigh: 'thigh', calf: 'calf',
    outseam: 'outseam', skirtLength: 'skirt length', torsoLength: 'bodice length',
    footLength: 'foot length', footWidth: 'foot width', shoeSize: 'shoe size',
    head: 'head', wrist: 'wrist', neck: 'neck',
    bagWidth: 'bag width', bagHeight: 'bag height', bagDepth: 'bag depth',
    scarfLength: 'length', scarfWidth: 'width'
};

// The buyer's required measurements per garment category (mirrors
// BUYER_CATEGORY_FIELDS in public/webapp/app.js). The server re-checks this
// list before it spends a single vision call or render credit.
const BUYER_CATEGORY_FIELDS = {
    outerwear: ['height', 'chest', 'waist', 'hip', 'shoulder', 'arm', 'sleeve', 'neck'],
    top: ['height', 'chest', 'waist', 'shoulder', 'arm', 'sleeve', 'neck'],
    bottom: {
        trousers: ['height', 'waist', 'hip', 'thigh', 'inseam', 'outseam'],
        skirt: ['height', 'waist', 'hip', 'skirtLength']
    },
    dress: ['height', 'chest', 'waist', 'hip', 'shoulder', 'torsoLength', 'sleeve'],
    suit: ['height', 'chest', 'waist', 'hip', 'shoulder', 'arm', 'sleeve', 'thigh', 'inseam', 'neck'],
    shoes: ['footLength', 'footWidth'],
    accessory: {
        hat: ['head'], belt: ['waist'], bag: [], scarf: ['neck', 'scarfLength'],
        necklace: ['neck'], bracelet: ['wrist'], other: []
    }
};

const BUYER_FIELD_LABELS = {
    height: 'Height', chest: 'Chest circumference', waist: 'Waist circumference', hip: 'Hip circumference',
    shoulder: 'Shoulder width', arm: 'Upper arm circumference', sleeve: 'Sleeve length',
    thigh: 'Thigh circumference', inseam: 'Inside leg', outseam: 'Outseam',
    skirtLength: 'Skirt length', torsoLength: 'Bodice length',
    footLength: 'Foot length', footWidth: 'Foot width',
    head: 'Head circumference', wrist: 'Wrist circumference', neck: 'Neck circumference',
    scarfLength: 'Scarf length'
};

function buyerFieldsFor(category, subtype) {
    const spec = BUYER_CATEGORY_FIELDS[category];
    if (!spec) return [];
    if (Array.isArray(spec)) return spec;
    const key = garmentTags.subtypeFor(category, subtype) || Object.keys(spec)[0];
    return spec[key] || [];
}

// Plausible range (cm) for an adult garment's circumference/length. The vision
// measurer can misread the scale -- a measuring tape lying in a flat-lay photo
// produced chest 35 / waist 25 -- and comparing a real body against that says
// "the garment is 15 cm too small", which renders tight, gaping clothes on a
// body that should get loose ones. Anything outside the range is dropped; if
// nothing plausible is left the body-only tier instructions take over.
const GARMENT_PLAUSIBLE = {
    chest: [60, 180], waist: [45, 170], hip: [65, 190], shoulder: [28, 70],
    sleeve: [40, 95], inseam: [45, 105], arm: [20, 55], thigh: [35, 95],
    calf: [22, 65], neck: [25, 60], height: [140, 210]
};

function plausibleGarment(measurements) {
    if (!measurements) return null;
    const out = {};
    Object.keys(measurements).forEach((key) => {
        const value = Number(measurements[key]);
        if (!(value > 0)) return;
        const range = GARMENT_PLAUSIBLE[key];
        if (range && (value < range[0] || value > range[1])) return;
        out[key] = value;
    });
    return Object.keys(out).length ? out : null;
}

/**
 * Turns two sets of numbers into a decision.
 *
 * Telling a model "waist 102 cm" and "the garment is a size M" leaves it to
 * guess, and it guesses generously -- it resizes the garment so the model looks
 * comfortable. Measuring the garment too means the comparison can be stated as
 * a fact: this garment is 14 cm too small at the waist, so it has to look 14 cm
 * too small at the waist.
 *
 * Returns '' when there is nothing to compare, so the caller can append it
 * unconditionally.
 */
function fitInstruction(bodyM, garmentM, categoryInfo) {
    const cat = categoryInfo && categoryInfo.category ? categoryInfo.category : '';
    const allowed = cat ? garmentTags.fieldsFor(cat, categoryInfo.subtype || '') : null;
    const inCategory = (key) => !allowed || allowed.includes(key);
    const heightCm = Number(bodyM && bodyM.height);
    const heightNote = heightCm > 0
        ? `The person is ${Math.round(heightCm)} cm tall; keep their proportions consistent with that height. `
        : '';
    const pairs = [];
    FIT_FIELDS.concat(['outseam', 'skirtLength', 'torsoLength', 'footLength', 'footWidth', 'shoeSize', 'head', 'wrist',
        'bagWidth', 'bagHeight', 'bagDepth', 'scarfLength', 'scarfWidth']).forEach((key) => {
        if (!inCategory(key)) return;
        const body = Number(bodyM && bodyM[key]);
        const garment = Number(garmentM && garmentM[key]);
        if (!(body > 0) || !(garment > 0)) return;
        pairs.push({ key, body, garment, diff: garment - body });
    });
    if (!pairs.length) {
        // No garment measurement, so there is nothing to compare -- but the body
        // numbers must still reach the model. This is the behaviour the app had
        // before measuring existed, kept so a buyer who skips the garment step
        // does not silently lose the fields they filled in.
        const stated = FIT_FIELDS.concat(['outseam', 'skirtLength', 'torsoLength', 'footLength', 'footWidth', 'shoeSize', 'head', 'wrist'])
            .filter((k) => inCategory(k) && Number(bodyM && bodyM[k]) > 0)
            .map((k) => `${FIT_LABELS[k]} ${Math.round(Number(bodyM[k]))} cm`);
        if (heightCm > 0) stated.unshift(`height ${Math.round(heightCm)} cm`);
        if (!stated.length) return '';

        const parts = [`Body measurements: ${stated.join(', ')}. Fit the garment to this body.`];

        // No garment measurement means no arithmetic comparison -- but the body
        // numbers still have to change how the garment sits. Threshold bands
        // left dead zones (waist 78, thigh 56 ... got no instruction at all, so
        // two different bodies produced the same prompt and the same image).
        // Every field is mapped continuously against a typical adult midpoint
        // instead, so any value lands somewhere.
        const MID = { chest: 95, waist: 77, thigh: 56, arm: 29, calf: 36 };
        const tier = { farSnug: [], snug: [], slightSnug: [], normal: [], slightLoose: [], loose: [], farLoose: [] };
        ['chest', 'waist', 'thigh', 'arm', 'calf'].forEach((k) => {
            if (!inCategory(k)) return;
            const v = Number(bodyM[k]) || 0;
            if (!(v > 0)) return;
            const d = (v - MID[k]) / MID[k];
            const label = `${FIT_LABELS[k]} ${Math.round(v)} cm`;
            if (d >= 0.20) tier.farSnug.push(label);
            else if (d >= 0.08) tier.snug.push(label);
            else if (d >= 0.03) tier.slightSnug.push(label);
            else if (d <= -0.20) tier.farLoose.push(label);
            else if (d <= -0.08) tier.loose.push(label);
            else if (d <= -0.03) tier.slightLoose.push(label);
            else tier.normal.push(label);
        });

        // Seven tiers, each with its own wording. Two slim bodies that used to
        // share one "loose" sentence (68/25/88/52/34 and 45/20/70/40/25) now
        // get visibly different instructions: loose vs VERY LOOSELY.
        if (tier.farLoose.length) {
            parts.push(
                `This body is far slimmer than average at the ${tier.farLoose.join(', ')}. The garment ` +
                'must hang VERY LOOSELY there -- clearly oversized, with folds and a visible gap ' +
                'between cloth and body; it must not cling or look fitted. The blouse/shirt must ' +
                'billow away from the body (a visible gap at the waist and under the arms, sleeves ' +
                'wider than the arms, fabric folded), and the trousers must be loose at the thighs ' +
                'and calves. It must look like the same garment in a size that is clearly too big ' +
                'for this person.'
            );
        }
        if (tier.loose.length) {
            parts.push(
                `This body is slimmer than average at the ${tier.loose.join(', ')}. The garment hangs ` +
                'loosely there with visible ease and room between cloth and body -- it must not ' +
                'look tight or shrink-wrapped at those areas.'
            );
        }
        if (tier.slightLoose.length) {
            parts.push(
                `This body is slightly slimmer than average at the ${tier.slightLoose.join(', ')}. ` +
                'Give the garment a little ease there -- relaxed, not tight.'
            );
        }
        if (tier.normal.length) {
            parts.push(
                `Close to average at the ${tier.normal.join(', ')} -- a normal fit there, neither tight nor baggy.`
            );
        }
        if (tier.slightSnug.length) {
            parts.push(
                `This body is slightly fuller than average at the ${tier.slightSnug.join(', ')}. The ` +
                'garment sits a little closer there -- lightly snug, not strained.'
            );
        }
        if (tier.snug.length) {
            parts.push(
                `This body is fuller than average at the ${tier.snug.join(', ')}. The garment must sit ` +
                'SNUG there: fabric stretched close against the body, seams taut, no loose excess ' +
                'cloth at those areas. Do not resize or re-cut the garment to hide it.'
            );
        }
        if (tier.farSnug.length) {
            parts.push(
                `This body is far fuller than average at the ${tier.farSnug.join(', ')}. The garment ` +
                'must sit VERY TIGHT there -- stretched across the body, seams pulling, fabric ' +
                'clinging, no loose cloth at all. If the garment has buttons at the front, at ' +
                'least one or two buttons must be visibly open and gaping apart, the fabric ' +
                'pulled apart between the buttons; never render every button closed.'
            );
        }

        const chest = Number(bodyM.chest) || 0;
        const waist = Number(bodyM.waist) || 0;
        if (inCategory('waist') && (chest >= 110 || waist >= 95)) {
            parts.push('The body is larger than the garment. Render the garment TIGHT on it: ' +
                'fabric stretched across the chest and stomach, seams taut, the belly pressing ' +
                'visibly through the fabric. On a button-front shirt at least one or two buttons ' +
                'MUST be visibly undone and gaping open at the front -- never render a ' +
                'button-front shirt fully closed on this body. Do not enlarge the garment to ' +
                'make it fit.');
        }
        return heightNote + parts.join(' ');
    }

    const lines = pairs.map((p) => {
        const gap = Math.abs(p.diff);
        const verdict = p.diff < 0 ? `${gap} cm too small` : `${gap} cm too large`;
        return `${FIT_LABELS[p.key]}: body ${Math.round(p.body)} cm, garment ${Math.round(p.garment)} cm ` +
            `(${gap < 2 ? 'matches' : verdict})`;
    });

    const parts = [`Measured garment against the body -- ${lines.join('; ')}.`];

    const tight = pairs.filter((p) => p.diff <= -3).sort((a, b) => a.diff - b.diff);
    const loose = pairs.filter((p) => p.diff >= 6);

    if (tight.length) {
        const worst = tight[0];
        parts.push(
            `This garment is genuinely too small at the ${tight.map((p) => FIT_LABELS[p.key]).join(' and ')} ` +
            `-- ${Math.abs(worst.diff)} cm short at the ${FIT_LABELS[worst.key]}. It MUST look too small: ` +
            'the fabric stretches across the body, seams pull taut, buttons strain and gape open ' +
            '(at least one or two buttons visibly undone on a button-front shirt -- never every ' +
            'button closed), and the flesh presses visibly against the cloth. Do not enlarge, resize ' +
            'or re-cut the garment to make it fit, and do not hide the gap with folds or shadow.'
        );
    } else if (loose.length) {
        // Some dimensions are much larger while others (a shoulder or sleeve)
        // still match. This used to fall through to "close -> normal fit",
        // which told the model to tailor the garment in -- the exact opposite
        // of what the numbers say. Any loose dimension now wins.
        const looseLabels = loose.map((p) => FIT_LABELS[p.key]).join(' and ');
        const most = Math.round(Math.max(...loose.map((p) => p.diff)));
        parts.push(
            `This garment is genuinely too large at the ${looseLabels} -- up to ${most} cm extra. ` +
            'It MUST look too big there: the fabric hangs loosely with visible ease and folds, a ' +
            'gap between cloth and body, sleeves wider than the arms, the blouse billowing away ' +
            'from the waist and the trousers loose at the thighs and calves. Do not tailor it in ' +
            'or make it look fitted.'
        );
        if (loose.length === pairs.length) {
            parts.push(
                'Every measurement is larger than the body, so this garment is oversized on it. Let it ' +
                'hang loose with visible excess fabric and dropped shoulders rather than tailoring it in.'
            );
        }
    } else {
        parts.push('These measurements are close, so the garment should sit as a normal fit.');
    }

    return heightNote + parts.join(' ');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function retryAfterMs(header) {
    if (!header) return 0;
    const seconds = Number(header);
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
    const when = Date.parse(header);
    return Number.isNaN(when) ? 0 : Math.max(0, when - Date.now());
}

/** AvalAI sends `x-ratelimit-reset-requests: 43s` rather than Retry-After. */
function rateLimitHint(response) {
    const after = response.headers.get('retry-after');
    if (after) return after;
    const reset = response.headers.get('x-ratelimit-reset-requests');
    if (!reset) return null;
    const seconds = parseFloat(String(reset).replace(/[^0-9.]/g, ''));
    return Number.isFinite(seconds) ? String(seconds) : null;
}

function backoffDelay(attempt, retryAfterHeader) {
    // Honour Retry-After when it is longer than our own 2s/4s/8s/16s ladder,
    // but cap it: a 60s hint would blow past the 60s function limit.
    const exponential = Math.min(BASE_BACKOFF_MS * (2 ** attempt), MAX_BACKOFF_MS);
    const suggested = Math.min(retryAfterMs(retryAfterHeader), MAX_BACKOFF_MS);
    const jitter = Math.floor(Math.random() * JITTER_MS);
    return Math.floor(Math.max(exponential, suggested) + jitter);
}

/** Turn a data URL or a remote URL into bytes we can append as a file part. */
async function toUploadPart(imageUrl, index) {
    if (/^https?:\/\//i.test(imageUrl)) {
        const response = await fetch(imageUrl, { signal: AbortSignal.timeout(12000) });
        if (!response.ok) throw new ApiError(400, 'BAD_IMAGE', 'A reference photo could not be downloaded.');
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length > MAX_IMAGE_BYTES) throw new ApiError(413, 'IMAGE_TOO_LARGE', 'One of the photos is too large.');
        const mime = response.headers.get('content-type') || 'image/jpeg';
        return { buffer, mime, filename: `ref-${index + 1}.jpg` };
    }
    const match = imageUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.*)$/i);
    if (!match) throw new ApiError(400, 'BAD_IMAGE', 'One of the photos is malformed.');
    const mime = match[1].toLowerCase();
    const ext = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
    return {
        buffer: Buffer.from(match[2], 'base64'),
        mime,
        filename: `ref-${index + 1}.${ext}`
    };
}

async function buildForm({ images, prompt, uid, model }) {
    const activeModel = model || MODEL;
    const form = new FormData();
    form.append('model', activeModel);
    form.append('prompt', prompt);
    form.append('n', String(IMAGE_COUNT));

    // OpenAI image models understand these; third-party models reject or ignore
    // them, and a rejected field fails the whole request.
    if (isOpenAiImageModel(activeModel)) {
        form.append('size', IMAGE_SIZE);
        form.append('quality', IMAGE_QUALITY);
        form.append('user', uid); // per-end-user id for AvalAI abuse monitoring
    }
    // output_format / output_compression are deliberately NOT sent: the live
    // API ignores them on edits and always returns PNG. We convert below.
    for (let i = 0; i < images.length; i++) {
        const part = await toUploadPart(images[i], i);
        form.append(UPLOAD_FIELD, new Blob([part.buffer], { type: part.mime }), part.filename);
    }
    return form;
}

/** Never trust the declared format: read the magic bytes we actually got. */
function detectMime(base64) {
    const head = Buffer.from(String(base64).slice(0, 32), 'base64');
    if (head.slice(0, 4).toString('hex') === '89504e47') return 'image/png';
    if (head.slice(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
    if (head.slice(0, 4).toString('ascii') === 'RIFF' && head.slice(8, 12).toString('ascii') === 'WEBP') {
        return 'image/webp';
    }
    return `image/${OUTPUT_FORMAT}`;
}

/**
 * AvalAI documents three response shapes. Handle all of them, then normalise
 * to WebP locally: the live edits route returns a 1.5 MB PNG even when asked
 * for webp, which is exactly the bandwidth this route is meant to avoid.
 */
async function takeImage(payload) {
    const first = payload?.data?.[0];
    if (!first) throw new ApiError(502, 'NO_IMAGE_RETURNED', 'The image service returned no image.');

    let bytes;
    let resultUrl = null;
    if (typeof first.b64_json === 'string' && first.b64_json.length > 0) {
        bytes = Buffer.from(first.b64_json, 'base64');
    } else {
        const url = typeof first.url === 'string' ? first.url : '';
        if (url.startsWith('data:')) {
            const comma = url.indexOf(',');
            if (comma < 0) throw new ApiError(502, 'NO_IMAGE_RETURNED', 'The image service returned a malformed image.');
            bytes = Buffer.from(url.slice(comma + 1), 'base64');
        } else if (/^https?:\/\//i.test(url)) {
            const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
            if (!response.ok) throw new ApiError(502, 'IMAGE_DOWNLOAD_FAILED', 'The generated image could not be downloaded.');
            bytes = Buffer.from(await response.arrayBuffer());
            resultUrl = url;
        } else {
            throw new ApiError(502, 'NO_IMAGE_RETURNED', 'The image service returned no image.');
        }
    }
    if (bytes.length > MAX_OUTPUT_BYTES) throw new ApiError(502, 'IMAGE_TOO_LARGE', 'The generated image is too large.');

    try {
        const webp = await sharp(bytes).webp({ quality: OUTPUT_COMPRESSION }).toBuffer();
        return { imageBase64: webp.toString('base64'), resultUrl, imageMime: 'image/webp' };
    } catch (error) {
        // sharp is a native module; if it ever fails on a Vercel runtime we
        // still owe the user the picture, just in its original format.
        console.error('try-on: webp conversion failed:', error.message);
        return { imageBase64: bytes.toString('base64'), resultUrl, imageMime: detectMime(bytes.toString('base64')) };
    }
}

/**
 * One call, with a bounded retry ladder for 429/503.
 *
 * Only 429 and 503 are retried. A timeout or a connection drop is NOT retried:
 * by then the provider may already have started (and billed) a generation, and
 * retrying would buy a second image the user never asked for. 429/503 are safe
 * because the provider explicitly refused the work.
 */
async function generateWithRetry({ key, images, prompt, uid, startedAt, model }) {
    const functionDeadline = startedAt + FUNCTION_DEADLINE_MS;
    let retryCount = 0;
    let backoffSpent = 0;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        const timeLeft = functionDeadline - Date.now();
        if (timeLeft < MIN_ATTEMPT_BUDGET_MS) break;

        const controller = new AbortController();
        const timeout = setTimeout(
            () => controller.abort(),
            Math.min(ATTEMPT_TIMEOUT_MS, Math.max(1000, timeLeft - 2000))
        );

        let response;
        let raw = '';
        try {
            // Rebuild the form for every attempt: a FormData body is streamed
            // and must not be reused after a failed request.
            const form = await buildForm({ images, prompt, uid, model });
            response = await fetch(AVALAI_EDITS_URL, {
                method: 'POST',
                // No Content-Type: undici sets the multipart boundary itself.
                headers: { Authorization: `Bearer ${key}` },
                body: form,
                signal: controller.signal
            });
            raw = await response.text();
        } catch (error) {
            throw new ApiError(502, 'UPSTREAM_UNREACHABLE', 'The image service did not respond. Please try again.');
        } finally {
            clearTimeout(timeout);
        }

        if (response.ok) {
            let payload;
            try {
                payload = JSON.parse(raw);
            } catch (error) {
                throw new ApiError(502, 'BAD_UPSTREAM_RESPONSE', 'The image service returned an unreadable response.');
            }
            return takeImage(payload);
        }

        const status = response.status;
        if (!RETRYABLE_STATUS.has(status) || retryCount >= MAX_RETRIES) {
            // Keep the provider's short message in the logs, never in the
            // client response -- it can echo back parts of the request.
            console.error(`try-on: AvalAI ${status}: ${raw.slice(0, 200)}`);
            if (status === 429 || status === 503) {
                throw new ApiError(429, 'RATE_LIMIT', 'The image service is busy right now. Please try again in a minute.');
            }
            if (status === 401 || status === 403) {
                const allowed = status === 403 ? await allowedImageModels(key) : [];
                throw new ApiError(503, 'PROVIDER_AUTH', keyProblemMessage(status, model, allowed, raw), status);
            }
            throw new ApiError(502, 'PROVIDER_REJECTED', 'The image service could not process these photos.');
        }

        retryCount += 1;
        const delay = backoffDelay(retryCount - 1, rateLimitHint(response));
        // Do not start another attempt we cannot finish inside maxDuration.
        if (Date.now() + delay + MIN_ATTEMPT_BUDGET_MS > functionDeadline) break;
        if (backoffSpent + delay > RETRY_BUDGET_MS) break;
        backoffSpent += delay;
        console.warn(`try-on: AvalAI ${status}, retry ${retryCount}/${MAX_RETRIES} in ${delay}ms`);
        await sleep(delay);
    }

    throw new ApiError(429, 'RATE_LIMIT', 'The image service is busy right now. Please try again in a minute.');
}

/* -------------------------------------------------------------------------- */
/* 5. Quota -- one code = 10 images                                            */
/* -------------------------------------------------------------------------- */

async function readEntitlement(db, uid, email) {
    const userRef = db.collection('users').doc(uid);
    // Same allowlist /api/whoami uses. Admins and subscribers are unlimited.
    const [userSnap, isAdmin] = await Promise.all([
        userRef.get(),
        isAdminUser({ uid, email })
    ]);
    const data = userSnap.data() || {};
    return {
        userRef,
        privileged: isAdmin || data.isSubscribed === true,
        remaining: Math.max(0, Math.floor(Number(data.freeUsesRemaining) || 0))
    };
}

/**
 * Called only after the image bytes exist. A transaction makes two rapid
 * clicks or two Vercel invocations deduct exactly two credits, not one.
 */
async function chargeOneCredit(db, userRef) {
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(userRef);
        const data = snap.data() || {};
        if (data.isSubscribed === true) return null; // re-check inside the tx
        const current = Math.max(0, Math.floor(Number(data.freeUsesRemaining) || 0));
        if (current <= 0) return 0; // concurrent request spent the last credit
        const next = current - 1;
        tx.set(userRef, {
            freeUsesRemaining: next,
            lastTryonAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        return next;
    });
}

function sendError(res, error) {
    const isKnown = error instanceof ApiError;
    const status = isKnown ? error.status : 500;
    const code = isKnown ? error.code : 'GENERATION_FAILED';
    if (status >= 500) console.error('try-on failed:', error.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(status).json({
        success: false,
        code,
        error: isKnown ? error.message : 'The try-on failed. Please try again.',
        // The status number only -- never the provider's message, which can
        // echo parts of the request back.
        ...(isKnown && error.detail ? { providerStatus: error.detail } : {})
    });
}

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({ success: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed' });
    }

    const startedAt = Date.now();
    res.setHeader('Cache-Control', 'no-store');

    // Safety net. This route moved from WaveSpeed to AvalAI, and AvalAI needs
    // its own `avalai` env var. If that var is missing but the old `wavespeed`
    // key is still configured, serve the request with the old implementation
    // rather than 500-ing every try-on. Deploy order stops mattering.
    if (!process.env.avalai && (process.env.wavespeed || process.env.WAVESPEED_API_KEY)) {
        console.warn('tryon: avalai key missing, falling back to wavespeed');
        return wavespeedTryOn(req, res);
    }

    try {
        let decoded;
        try {
            decoded = await verifyFirebaseRequest(req);
        } catch (error) {
            throw new ApiError(401, 'AUTH_REQUIRED', 'Please sign in again.');
        }
        const uid = decoded?.uid;
        if (!uid) throw new ApiError(401, 'AUTH_REQUIRED', 'Please sign in again.');

        const key = apiKey();
        if (!key) throw new ApiError(503, 'SERVICE_NOT_CONFIGURED', 'The image service is not configured.');

        const body = req.body || {};
        const person = asImageUrl(body.userPhotoBase64 || body.personImage || body.image);
        const garmentValues = Array.isArray(body.clothingPhotosBase64)
            ? body.clothingPhotosBase64
            : [body.clothingPhotosBase64 || body.garment];
        const garments = garmentValues
            .filter(Boolean)
            .map(asImageUrl)
            .slice(0, MAX_INPUT_IMAGES - 1);

        if (!person || garments.length === 0) {
            throw new ApiError(400, 'MISSING_PHOTOS', 'Both the person photo and at least one garment photo are required.');
        }
        const images = [person, ...garments];
        validateImages(images);

        // Check the allowance BEFORE spending anything at the provider -- and
        // before spending a Gemini call on measuring the garment.
        const db = admin.firestore();
        const entitlement = await readEntitlement(db, uid, decoded?.email);
        if (!entitlement.privileged && entitlement.remaining <= 0) {
            throw new ApiError(402, 'NO_CREDITS', `Your ${FREE_USES_PER_CODE} free images are used up. Redeem a new code to continue.`);
        }

        // Measure the garment here, not in the UI. The buyer uploads a photo that
        // happens to contain a ruler, a battery, an A4 sheet, a button or a face,
        // and the server works the scale out from whichever it finds. Asking them
        // to press "measure" first meant most try-ons ran with no garment size at
        // all, and the fit was a guess.
        // An empty object is truthy, so check for actual numbers -- otherwise a
        // client that always sends `{}` would silently skip the measurement.
        let garmentMeasurements = body.garmentMeasurements && Object.keys(body.garmentMeasurements).length
            ? body.garmentMeasurements
            : null;

        // A tagged photo carries its own measurements inside a QR badge. Read
        // every garment photo: the first tag supplies the measurements, and all
        // of them tell the server which garment categories are being tried on.
        const tagResults = [];
        for (const g of garments) {
            tagResults.push(await readGarmentTag(g));
        }
        const firstTag = tagResults.find(Boolean) || null;
        if (!garmentMeasurements && firstTag) {
            garmentMeasurements = firstTag.measurements;
            console.log(`try-on: garment tag read (${firstTag.size} ${firstTag.subtype || firstTag.category}, ` +
                `${Object.keys(firstTag.measurements).length} measurements)`);
        }

        // Which categories are being tried on: the QR tags on the photos, or --
        // when no tag could be read -- the categories the buyer picked on the
        // measurement tabs (sent as garmentCategories). Old clients send
        // neither; they keep the legacy optional-measurements behaviour.
        const requiredCats = [];
        const addCat = (category, subtype) => {
            if (!category || !BUYER_CATEGORY_FIELDS[category]) return;
            const sub = garmentTags.subtypeFor(category, subtype);
            const key = category + '|' + sub;
            if (!requiredCats.some((c) => c.key === key)) requiredCats.push({ key, category, subtype: sub });
        };
        tagResults.forEach((t) => { if (t && t.category) addCat(t.category, t.subtype); });
        if (!requiredCats.length && Array.isArray(body.garmentCategories)) {
            body.garmentCategories.slice(0, 5).forEach((c) => { if (c && c.category) addCat(c.category, c.subtype); });
        }

        const typedBody = body.bodyMeasurements && Object.keys(body.bodyMeasurements).length
            ? body.bodyMeasurements
            : {};

        // Every required measurement of the selected categories must be typed
        // in before anything is spent: no vision call, no render, no credit.
        if (requiredCats.length) {
            const missing = [];
            requiredCats.forEach((c) => {
                buyerFieldsFor(c.category, c.subtype).forEach((f) => {
                    if (!(Number(typedBody[f]) > 0)) missing.push(BUYER_FIELD_LABELS[f] || f);
                });
            });
            if (missing.length) {
                const unique = [...new Set(missing)];
                throw new ApiError(400, 'MEASUREMENTS_REQUIRED',
                    `Please fill in these measurements before generating: ${unique.join(', ')}.`);
            }
        }

        const missingBody = FIT_FIELDS.some((field) => !(Number(typedBody[field]) > 0));

        // Measurement runs on the same AvalAI key as the render. It used to call
        // Gemini, which had no credit on this account, so every measurement
        // failed silently and the try-on ran with no garment size at all.
        const canMeasure = !!key;

        // Both measurements run at once. In sequence they would eat 30 s of the
        // 60 s function budget before the render even starts.
        const [garmentMeasured, bodyMeasured] = await Promise.all([
            (!garmentMeasurements && canMeasure)
                ? measureGarment({ imageBase64: garments[0], referenceType: 'auto', apiKey: key })
                    .catch((error) => {
                        // A try-on without a measured garment is still a try-on.
                        console.error('try-on: garment measurement failed:', error.message);
                        return null;
                    })
                : null,
            (missingBody && canMeasure)
                ? measureBody({ imageBase64: person, apiKey: key })
                    .catch((error) => {
                        console.error('try-on: body measurement failed:', error.message);
                        return null;
                    })
                : null
        ]);

        if (!garmentMeasurements && garmentMeasured) {
            garmentMeasurements = garmentMeasured.result.measurements;
        }
        // Drop impossible numbers from the vision measurer before they reach
        // the fit comparison (see GARMENT_PLAUSIBLE).
        if (garmentMeasurements) {
            const cleaned = plausibleGarment(garmentMeasurements);
            if (!cleaned) {
                console.warn('try-on: garment measurements were implausible, ignoring them:', JSON.stringify(garmentMeasurements));
            }
            garmentMeasurements = cleaned;
        }

        // What the person typed always wins; the photo only fills the gaps they
        // left. Overwriting a typed number with a guess from a selfie would be
        // the worst of both.
        const bodyMeasurements = Object.assign(
            {},
            bodyMeasured ? bodyMeasured.measurements : {},
            typedBody
        );
        if (bodyMeasured) {
            console.log(`try-on: body measured from ${bodyMeasured.reference || 'the photo'} ` +
                `(confidence ${bodyMeasured.confidence}); ${Object.keys(typedBody).length} fields typed`);
        }

        // The client sends the numbers, not a sentence: the comparison between
        // body and garment is arithmetic and belongs on the server.
        const primaryCat = requiredCats[0] || null;
        const fit = fitInstruction(bodyMeasurements, garmentMeasurements, primaryCat);
        const prompt = buildPrompt(body.prompt, garments.length) + (fit ? ' ' + fit : '');

        let generated;
        let usedModel = MODEL;
        try {
            generated = await generateWithRetry({ key, images, prompt, uid, startedAt, model: MODEL });
        } catch (error) {
            // A rejected request usually means this model does not accept the
            // shape we send. One retry on the known-good model keeps try-on
            // alive instead of handing the user a dead button.
            //
            // A 403 is deliberately NOT retried: it is an account-level denial
            // that applies to every model, so a second call only burns a round
            // trip and replaces the first model's explanation with the second's.
            if (error.code === 'PROVIDER_REJECTED' && MODEL !== FALLBACK_MODEL) {
                console.warn(`try-on: ${MODEL} rejected the request, falling back to ${FALLBACK_MODEL}`);
                usedModel = FALLBACK_MODEL;
                generated = await generateWithRetry({ key, images, prompt, uid, startedAt, model: FALLBACK_MODEL });
            } else {
                throw error;
            }
        }

        // Deduct only now, once the image is successfully generated. If this
        // write fails we still return the picture: charging a user twice is
        // worse than occasionally eating one image's cost.
        let freeUsesRemaining = entitlement.remaining;
        let quotaCharged = false;
        if (!entitlement.privileged) {
            try {
                const after = await chargeOneCredit(db, entitlement.userRef);
                if (after !== null) {
                    freeUsesRemaining = after;
                    quotaCharged = true;
                }
            } catch (error) {
                console.error('try-on: quota write failed:', error.message);
            }
        }

        return res.status(200).json({
            success: true,
            imageBase64: generated.imageBase64,
            resultUrl: generated.resultUrl,
            imageMime: generated.imageMime,
            model: usedModel,
            freeUsesRemaining,
            quotaCharged
        });
    } catch (error) {
        return sendError(res, error);
    }
}
