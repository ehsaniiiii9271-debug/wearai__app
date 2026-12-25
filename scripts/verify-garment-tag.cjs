/**
 * Proves the garment-tag mechanism end to end.
 *
 * The claim being tested is: a brand can attach the model's measurements to a
 * photo, and the app can recover them from a screenshot of that photo, without
 * an API call, without a database, and without any other app being able to make
 * sense of it.
 *
 * So the test does not stop at "the bytes round-trip". It renders a real QR
 * badge onto a real photograph, then pushes that photo through the same
 * pipeline a buyer's screenshot goes through -- the re-encode a social network
 * applies, a downscale, a crop -- and decodes it back every time.
 *
 * Run: node scripts/verify-garment-tag.cjs [optional-photo.jpg]
 */

const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const sharp = require('sharp');
const tags = require('../lib/garment-tag');

const jsQR = require('jsqr').default || require('jsqr');

const KEY = Buffer.from('6b1f9c2e4a7d8035be14f6a92c3d7e5081a4b6c8d0e2f3415263748596071829', 'hex');

let passed = 0;
let failed = 0;

function check(name, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (ok) { passed++; console.log('PASS  ' + name); }
    else {
        failed++;
        console.log('FAIL  ' + name);
        console.log('        expected ' + JSON.stringify(expected));
        console.log('        actual   ' + JSON.stringify(actual));
    }
}

function checkThat(name, condition, detail) {
    if (condition) { passed++; console.log('PASS  ' + name); }
    else { failed++; console.log('FAIL  ' + name + (detail ? '  -- ' + detail : '')); }
}

/* ------------------------------------------------------------------ image -- */

async function readPixels(buf) {
    const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return {
        pixels: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
        width: info.width,
        height: info.height
    };
}

/** Decodes the first QR code found in an image, or null. */
async function decodeQr(buf) {
    const { pixels, width, height } = await readPixels(buf);
    const found = jsQR(pixels, width, height);
    return found ? found.data : null;
}

/**
 * A textured, photo-like backdrop. Deliberately busy rather than flat: a QR
 * badge dropped on a plain colour would prove much less than one dropped on
 * something with detail behind it.
 */
async function syntheticPhoto(width, height) {
    const px = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 3;
            const base = 30 + 130 * (y / height);
            px[i] = Math.max(0, Math.min(255, base + ((x * 7 + y * 13) % 44) - 22));
            px[i + 1] = Math.max(0, Math.min(255, base * 0.86 + ((x * 11 + y * 5) % 38) - 19));
            px[i + 2] = Math.max(0, Math.min(255, base * 0.72 + ((x * 3 + y * 17) % 32) - 16));
        }
    }
    return sharp(px, { raw: { width, height, channels: 3 } }).png().toBuffer();
}

/** Renders the tag as a QR PNG, on a white pad so it reads over any garment. */
async function renderBadge(blob, { ecc, badgePx }) {
    const text = tags.toQrText(blob);
    const qr = await QRCode.toBuffer(text, {
        type: 'png',
        errorCorrectionLevel: ecc,
        margin: 4, // the spec's quiet zone; scanners need it
        width: badgePx,
        color: { dark: '#000000ff', light: '#ffffffff' }
    });
    const model = QRCode.create(text, { errorCorrectionLevel: ecc });
    return { buffer: qr, version: model.version, modules: model.modules.size };
}

/**
 * Drops the badge into the bottom-right corner.
 *
 * The margin is a fraction of the width, not a fixed number of pixels, because
 * that margin is what decides whether the badge survives a crop. Platforms
 * re-frame uploads, and a badge sitting 24px from the edge is gone the moment
 * anything trims the frame.
 */
async function attachBadge(photo, badge, { marginRatio = 0.09 } = {}) {
    const meta = await sharp(photo).metadata();
    const mark = await sharp(badge).metadata();
    const margin = Math.round(meta.width * marginRatio);
    return sharp(photo)
        .composite([{ input: badge, top: meta.height - margin - mark.height, left: meta.width - margin - mark.width }])
        .png()
        .toBuffer();
}

/** What a social network does to an upload before a buyer screenshots it. */
async function likeInstagram(buf, { width = 1080, quality = 82 } = {}) {
    return sharp(buf).resize({ width, withoutEnlargement: false }).jpeg({ quality }).toBuffer();
}

/* ------------------------------------------------------------------- tests -- */

async function main() {
    console.log('== garment tag: payload and crypto ==');

    const sample = {
        brandId: 9174,
        category: 'outerwear',
        size: 'L',
        height: 178, chest: 96, waist: 81, hip: 98,
        shoulder: 45, sleeve: 64, arm: 32, neck: 38
    };

    const blob = tags.seal(sample, KEY);
    // v2: 7 byte header + 1 mask byte + 8 values = 16 byte payload, + 12 nonce + 16 tag.
    check('a sealed v2 tag is 44 bytes (same as v1)', blob.length, 12 + 16 + 16);
    const text = tags.toQrText(blob);
    check('it becomes a 59 character QR payload (same as v1)', text.length, 59);
    checkThat('the QR payload is url-safe', /^[A-Za-z0-9_-]+$/.test(text), text);

    const reopened = tags.open(tags.fromQrText(text), KEY);
    const comparable = (t) => Object.fromEntries(
        ['brandId', 'category', 'size', ...tags.MEASUREMENTS].map((k) => [k, t[k]]));
    check('the measurements survive the round trip', comparable(reopened), comparable(sample));
    check('the reopened tag reports its schema version', reopened.version, tags.SCHEMA_VERSION);
    console.log('        -> ' + tags.describe(reopened));

    // Integrity: GCM authenticates, so a single altered bit must not open.
    const tampered = Buffer.from(blob);
    tampered[20] = tampered[20] ^ 0x01;
    let tamperRejected = false;
    try { tags.open(tampered, KEY); } catch (e) { tamperRejected = true; }
    checkThat('one flipped bit makes the tag refuse to open', tamperRejected);

    let wrongKeyRejected = false;
    try { tags.open(blob, Buffer.alloc(32, 7)); } catch (e) { wrongKeyRejected = true; }
    checkThat('a tag sealed with another key is unreadable', wrongKeyRejected);

    // A QR that is simply not ours must be rejected rather than crash the app.
    const foreign = await QRCode.toBuffer('https://example.com/some-other-qr', { type: 'png', width: 300 });
    const foreignText = await decodeQr(foreign);
    let foreignRejected = false;
    try { tags.open(tags.fromQrText(foreignText), KEY); } catch (e) { foreignRejected = true; }
    checkThat('an unrelated QR is rejected as not-a-tag', foreignRejected);

    // Out of range values must fail loudly at mint time, not silently wrap.
    let rangeRejected = false;
    try { tags.seal(Object.assign({}, sample, { chest: 300 }), KEY); } catch (e) { rangeRejected = true; }
    checkThat('a 300 cm chest is refused instead of wrapping around', rangeRejected);

    // A seller who only knows some of the numbers must still get a tag: a brand
    // may know the chest and the size but not the model's neck.
    const partial = tags.open(tags.seal(
        { brandId: 1, category: 'top', size: 'M', height: 170, chest: 92 }, KEY), KEY);
    check('a partly filled tag still opens', partial.chest, 92);
    checkThat('a measurement left blank is not stored at all', partial.waist === undefined);
    checkThat('and describe() does not claim a measurement nobody gave', !/waist|neck/.test(tags.describe(partial)));

    console.log('');
    console.log('== schema 2: per-category fields ==');

    // Every category/subtype round-trips its own fields and only its own.
    const categoryCases = [
        ['outerwear', '', { height: 178, chest: 96, waist: 81, hip: 98, shoulder: 45, sleeve: 64, arm: 32, neck: 38 }],
        ['top', '', { height: 170, chest: 92, waist: 76, shoulder: 42, sleeve: 60, arm: 28, neck: 37 }],
        ['bottom', 'trousers', { height: 175, waist: 80, hip: 96, thigh: 56, inseam: 80, outseam: 102 }],
        ['bottom', 'skirt', { height: 165, waist: 66, hip: 90, skirtLength: 62 }],
        ['dress', '', { height: 168, chest: 86, waist: 68, hip: 92, shoulder: 38, sleeve: 30, neck: 34 }],
        ['suit', '', { height: 182, chest: 104, waist: 92, hip: 102, shoulder: 48, sleeve: 65, thigh: 60, inseam: 82, neck: 41 }],
        ['shoes', '', { footLength: 27, footWidth: 10, shoeSize: 43 }],
        ['accessory', 'hat', { head: 57 }],
        ['accessory', 'belt', { waist: 84 }],
        ['accessory', 'bag', { bagWidth: 30, bagHeight: 24, bagDepth: 12 }],
        ['accessory', 'scarf', { scarfLength: 180, scarfWidth: 35 }],
        ['accessory', 'necklace', { neck: 38 }],
        ['accessory', 'bracelet', { wrist: 17 }],
        ['accessory', 'other', { scarfLength: 50, scarfWidth: 20 }]
    ];
    for (const [category, subtype, values] of categoryCases) {
        const sealed = tags.seal(Object.assign({ brandId: 42, category, subtype, size: 'M' }, values), KEY);
        const opened = tags.open(sealed, KEY);
        const same = Object.keys(values).every((k) => opened[k] === values[k]);
        const onlyOwn = Object.keys(opened).every((k) =>
            ['version', 'category', 'size', 'subtype', 'brandId'].includes(k) || values[k] !== undefined);
        checkThat(`v2 ${subtype || category}: its fields round-trip, nothing else stored`,
            same && onlyOwn && opened.category === category && (opened.subtype || '') === subtype,
            JSON.stringify(opened));
    }

    // Unrelated measurements never reach the QR: a chest sent on a shoes tag is dropped.
    const stray = tags.open(tags.seal(
        { brandId: 42, category: 'shoes', size: 'one-size', footLength: 26, footWidth: 10, chest: 99, waist: 88 }, KEY), KEY);
    checkThat('a chest sent on a shoes tag is not written into the QR', stray.chest === undefined && stray.waist === undefined);
    check('and the shoes fields still made it', stray.footLength, 26);

    // Schema 1 tags (already printed on photos) must keep opening.
    const legacyBlob = (() => {
        const crypto = require('crypto');
        const payload = Buffer.alloc(16);
        payload.writeUInt8(1, 0);
        payload.writeUInt8(tags.CATEGORIES.indexOf('outerwear'), 1);
        payload.writeUInt8(tags.SIZES.indexOf('L'), 2);
        payload.writeUInt32LE(9174, 3);
        [178, 96, 81, 98, 45, 64, 80, 56, 38].forEach((v, i) => payload.writeUInt8(v, 7 + i));
        const nonce = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', KEY, nonce);
        const body = Buffer.concat([cipher.update(payload), cipher.final()]);
        return Buffer.concat([nonce, body, cipher.getAuthTag()]);
    })();
    const legacy = tags.open(legacyBlob, KEY);
    check('a 44 byte schema-1 tag still opens', legacyBlob.length, 44);
    check('it reports version 1', legacy.version, 1);
    check('its measurements are intact', [legacy.height, legacy.chest, legacy.waist, legacy.neck], [178, 96, 81, 38]);
    checkThat('a schema-1 tag can also be read from its QR text', (() => {
        try { return tags.open(tags.fromQrText(tags.toQrText(legacyBlob)), KEY).version === 1; } catch (e) { return false; }
    })());

    console.log('');
    console.log('== reading a tag off a photo, the way a buyer would ==');

    const photoArg = process.argv[2];
    const photo = photoArg && fs.existsSync(photoArg)
        ? await sharp(photoArg).resize({ width: 1080 }).png().toBuffer()
        : await syntheticPhoto(1080, 1350);
    console.log('        backdrop: ' + (photoArg && fs.existsSync(photoArg) ? photoArg : 'synthetic textured image'));

    const scenarios = [
        ['pristine PNG (the brand\'s upload)', async (b) => b],
        ['after a social network re-encodes it (JPEG q82)', async (b) => likeInstagram(b)],
        ['after a re-encode and a downscale to 720px', async (b) => likeInstagram(await likeInstagram(b, { width: 720 }))],
        ['after a re-encode and a 6% crop off every edge', async (b) => {
            const meta = await sharp(b).metadata();
            const dx = Math.round(meta.width * 0.06);
            const dy = Math.round(meta.height * 0.06);
            return sharp(b)
                .extract({ left: dx, top: dy, width: meta.width - dx * 2, height: meta.height - dy * 2 })
                .jpeg({ quality: 82 })
                .toBuffer();
        }]
    ];

    const badgeSizes = [200, 160, 140, 120];
    const results = [];

    for (const ecc of ['M', 'H']) {
        for (const badgePx of badgeSizes) {
            const badge = await renderBadge(blob, { ecc, badgePx });
            const withBadge = await attachBadge(photo, badge.buffer);
            const share = Math.round((badgePx / 1080) * 100);
            const modulePx = (badgePx / badge.modules).toFixed(2);

            for (const [label, transform] of scenarios) {
                const delivered = await transform(withBadge);
                const decodedText = await decodeQr(delivered);

                let ok = false;
                if (decodedText) {
                    try {
                        const recovered = tags.open(tags.fromQrText(decodedText), KEY);
                        ok = recovered.chest === sample.chest && recovered.height === sample.height
                            && recovered.size === sample.size && recovered.brandId === sample.brandId;
                    } catch (e) { ok = false; }
                }
                results.push({ ecc, badgePx, share, modulePx, version: badge.version, modules: badge.modules, label, ok });
            }
        }
    }

    // ECC M is the configuration this ships with, so every case has to pass.
    // ECC H is measured alongside it to justify that choice, not to gate it: it
    // buys 30% error recovery at the cost of a denser code, which costs more
    // pixels per module than it gains back at small badge sizes.
    // ECC M is the configuration this ships with, so every case at or above the
    // floor has to pass. Sizes below the floor are measured and reported rather
    // than asserted: they are the evidence for where the floor is.
    const REQUIRED_MIN_BADGE = 140;

    console.log('');
    console.log(`-- ECC M at ${REQUIRED_MIN_BADGE}px and above (the shipping configuration): every case must pass --`);
    for (const r of results.filter((r) => r.ecc === 'M' && r.badgePx >= REQUIRED_MIN_BADGE)) {
        checkThat(`badge ${r.badgePx}px (${r.share}% of width, ${r.modulePx}px/module)  ${r.label}`, r.ok, 'could not be read back');
    }

    console.log('');
    console.log(`-- ECC M below the floor, measured --`);
    for (const r of results.filter((r) => r.ecc === 'M' && r.badgePx < REQUIRED_MIN_BADGE)) {
        console.log(`        ${r.ok ? 'readable    ' : 'not readable'}  badge ${r.badgePx}px (${r.share}% of width, ${r.modulePx}px/module)  ${r.label}`);
    }

    console.log('');
    console.log('-- ECC H, measured for comparison --');
    for (const r of results.filter((r) => r.ecc === 'H')) {
        console.log(`        ${r.ok ? 'readable    ' : 'not readable'}  v${r.version} (${r.modules} modules)  badge ${r.badgePx}px, ${r.modulePx}px/module  ${r.label}`);
    }

    const hLimit = badgeSizes.filter((px) =>
        results.filter((r) => r.ecc === 'H' && r.badgePx === px).every((r) => r.ok));
    console.log('        -> ECC H only holds up in every case at ' + Math.max(...hLimit) +
        'px and above; ECC M is the better trade here.');

    console.log('');
    console.log('== known limits (measured, not assumed) ==');

    // The measurements live in those pixels, so a crop that reaches the badge
    // destroys them. That is arithmetic rather than a defect -- it is exactly
    // why the badge is placed inside a safe margin above, and why the app should
    // keep a second route to the same data for images that arrive damaged.
    const clippedBadge = await (async () => {
        const b = await renderBadge(blob, { ecc: 'M', badgePx: 200 });
        const marked = await attachBadge(photo, b.buffer, { marginRatio: 0.02 });
        const meta = await sharp(marked).metadata();
        const dx = Math.round(meta.width * 0.06);
        return sharp(marked)
            .extract({ left: dx, top: dx, width: meta.width - dx * 2, height: meta.height - dx * 2 })
            .jpeg({ quality: 82 })
            .toBuffer();
    })();
    console.log('        badge 2% from the edge, then a 6% crop -> ' +
        ((await decodeQr(clippedBadge)) ? 'readable' : 'lost with the cropped pixels'));

    const tinyBadge = await renderBadge(blob, { ecc: 'M', badgePx: 70 });
    const tinyMarked = await attachBadge(photo, tinyBadge.buffer);
    console.log('        badge 70px (6% of width), ECC M       -> ' +
        ((await decodeQr(await likeInstagram(tinyMarked))) ? 'readable' : 'too small to survive a re-encode'));

    console.log('');
    console.log('== what a generic scanner sees ==');
    const badge = await renderBadge(blob, { ecc: 'M', badgePx: 200 });
    const generic = await decodeQr(badge.buffer);
    console.log('        characters : ' + generic);
    console.log('        as bytes   : ' + tags.fromQrText(generic).length + ' bytes of ciphertext');

    // The property that matters is not "the text looks random" -- base64 of any
    // random bytes will contain some digit pair by chance. It is that the
    // content cannot be recognised or recovered: sealing the same measurements
    // twice yields two unrelated codes, so nobody can even tell that two
    // photographs carry the same size.
    const resealed = tags.toQrText(tags.seal(sample, KEY));
    checkThat('the same measurements seal to an unrelated code every time', resealed !== text);

    let openedWithForeignKey = false;
    try { tags.open(tags.fromQrText(generic), Buffer.alloc(32, 3)); } catch (e) { openedWithForeignKey = true; }
    checkThat('the characters a generic scanner reads are useless without the key', openedWithForeignKey);
    check('and they are exactly one tag of ciphertext, nothing more',
        tags.fromQrText(generic).length, blob.length);

    console.log('');
    console.log(`== ${passed} passed, ${failed} failed ==`);
    process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error('harness error:', e); process.exit(1); });
