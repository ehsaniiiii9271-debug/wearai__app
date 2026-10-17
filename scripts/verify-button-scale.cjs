#!/usr/bin/env node
/**
 * Checks for the button-scale reference.
 *
 *   node scripts/verify-button-scale.cjs
 *
 * Two things are being verified:
 *
 *   1. The arithmetic. Ligne sizes, the solve-back-to-nearest-standard-size
 *      step, and the scale conversion are pure functions, so they can be
 *      checked exactly. If 30L is not 19.05 mm, every measurement derived from
 *      a blazer button is wrong by the same factor.
 *
 *   2. The parser. pages/api/measure-from-button.js trusts this module to turn
 *      whatever the model replied into measurements. The tests below feed it
 *      the shapes a model actually produces -- fenced JSON, prose around the
 *      object, an impossible chest of 900 cm, a page where nothing was visible
 *      -- and assert that none of it reaches the seller as a plausible number.
 */

const path = require('path');
const scale = require(path.join(__dirname, '..', 'lib', 'button-scale'));
const tags = require(path.join(__dirname, '..', 'lib', 'garment-tag'));

let passed = 0;
let failed = 0;

function check(name, condition, detail) {
    if (condition) {
        passed++;
        console.log(`  ok   ${name}`);
    } else {
        failed++;
        console.log(`  FAIL ${name}${detail ? ' -- ' + detail : ''}`);
    }
}

function eq(name, actual, expected) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    check(name, a === e, `expected ${e}, got ${a}`);
}

console.log('\n1. Ligne to millimetre table');
// The table from the brief. These are exact: 1L = ½₀ inch = 0.635 mm.
const TABLE = [
    [14, 8.89], [16, 10.16], [18, 11.43], [20, 12.70], [22, 13.97], [24, 15.24],
    [27, 17.14], [28, 17.78], [30, 19.05], [32, 20.32], [34, 21.59], [36, 22.86],
    [40, 25.40], [44, 27.94], [45, 28.57], [54, 34.29]
];
TABLE.forEach(([ligne, mm]) => {
    eq(`${ligne}L = ${mm} mm`, scale.ligneToMm(ligne), mm);
});

console.log('\n2. Every standard size round-trips');
let roundTripFails = [];
TABLE.forEach(([ligne, mm]) => {
    const solved = scale.solveButton(mm);
    if (solved.ligne !== ligne || solved.errorMm > 0.01) {
        roundTripFails.push(`${ligne}L -> ${solved.ligne}L (err ${solved.errorMm})`);
    }
});
check('exact mm solves back to its own ligne', roundTripFails.length === 0, roundTripFails.join(', '));

console.log('\n3. A measured button that is slightly off still snaps correctly');
// Real measurements off a photo are never exact. 0.3 mm of error must not
// change the answer, or the scale silently picks up a systematic bias.
const NEAR_MISSES = [
    [19.35, 30], [18.75, 30], [12.95, 20], [10.4, 16], [20.0, 32], [17.4, 27]
];
NEAR_MISSES.forEach(([mm, expectedLigne]) => {
    eq(`${mm} mm -> ${expectedLigne}L`, scale.solveButton(mm).ligne, expectedLigne);
});

console.log('\n4. A wildly wrong estimate is reported as such, not smoothed over');
// If the AI found the button edge badly, the residual is large. The caller
// needs to see that rather than receive a confident-looking ligne number.
const sloppy = scale.solveButton(35.8);
check('35.8 mm reports a large residual', sloppy.errorMm > 1.0, `error was ${sloppy.errorMm}`);
eq('35.8 mm still reports the nearest standard size', sloppy.ligne, 54);

console.log('\n5. Invalid input is refused, not coerced');
[
    ['zero', () => scale.solveButton(0)],
    ['negative', () => scale.solveButton(-12.7)],
    ['null', () => scale.solveButton(null)],
    ['text', () => scale.solveButton('thirteen')]
].forEach(([name, fn]) => {
    let threw = false;
    try { fn(); } catch (e) { threw = true; }
    check(`solveButton rejects ${name}`, threw);
});

[
    ['zero pixels', () => scale.scaleFromReference(0, 19.05)],
    ['zero mm', () => scale.scaleFromReference(60, 0)],
    ['negative pixels', () => scale.scaleFromReference(-5, 19.05)]
].forEach(([name, fn]) => {
    let threw = false;
    try { fn(); } catch (e) { threw = true; }
    check(`scaleFromReference rejects ${name}`, threw);
});

console.log('\n6. Scale conversion');
// Scale is millimetres per pixel, so a 320 px flat chest width is
// 320 x 0.3175 = 101.6 mm, and doubled around the body that is 203.2 mm.
// The trap being guarded against: reporting 101.6 mm as a circumference, which
// is the classic flat-lay measuring error and would size a coat two sizes small.
const mmPerPx = scale.scaleFromReference(60, 19.05);
eq('60 px / 19.05 mm gives 0.3175 mm per px', Math.round(mmPerPx * 10000) / 10000, 0.3175);
eq('320 px flat width is 101.6 mm half-chest', Math.round(320 * mmPerPx * 10) / 10, 101.6);
eq('doubled around the body is 203.2 mm', Math.round(320 * mmPerPx * 2 * 10) / 10, 203.2);
eq('203.2 mm is 20 cm to the nearest whole centimetre', Math.round(203.2 / 10), 20);

console.log('\n7. Reference descriptors');
const btn30 = scale.referenceFrom('button', { ligne: 30 });
eq('referenceFrom button 30L reports 19.05 mm', btn30.mm, 19.05);
check('referenceFrom button states the size in its prompt hint', /exactly 19\.05 mm across/.test(btn30.hint));
check('referenceFrom button carries the usage hint', btn30.usage === 'blazer');

const btnAuto = scale.referenceFrom('button');
eq('referenceFrom button without a size has no mm', btnAuto.mm, null);
check('referenceFrom button without a size asks the AI to detect it', /Identify its size/.test(btnAuto.hint));

const eye = scale.referenceFrom('eye');
eq('referenceFrom eye uses 11.7 mm', eye.mm, 11.7);
check('referenceFrom eye warns about the adult/child range', /24 mm in a large adult, 21 mm in a small child/.test(eye.hint));

let threw = false;
try { scale.referenceFrom('button', { ligne: 25 }); } catch (e) { threw = true; }
check('referenceFrom refuses a non-standard ligne (25L)', threw);

threw = false;
try { scale.referenceFrom('banana'); } catch (e) { threw = true; }
check('referenceFrom refuses an unknown reference type', threw);

console.log('\n8. Measurement normalisation');
const clean = scale.normaliseMeasurements({
    height: 178.4, chest: 104.7, waist: 94.2, hip: 106.9,
    shoulder: 45.1, sleeve: 64.8, inseam: 0, neck: 40.3
});
eq('rounds to whole centimetres', clean.chest, 105);
eq('a zero measurement is dropped, not sent as 0', 'inseam' in clean, false);
eq('keeps all six real values', Object.keys(clean).length, 6);
eq('the six are exactly the tag fields', Object.keys(clean).sort(), ['chest', 'hip', 'neck', 'shoulder', 'sleeve', 'waist']);

const dirty = scale.normaliseMeasurements({
    chest: 900,      // a hallucination
    waist: -5,       // nonsense
    hip: 'wide',     // type error
    shoulder: null,
    sleeve: Infinity,
    inseam: NaN,
    neck: 40
});
eq('drops a 900 cm chest', 'chest' in dirty, false);
eq('drops a negative waist', 'waist' in dirty, false);
eq('drops a non-numeric hip', 'hip' in dirty, false);
eq('drops a null shoulder', 'shoulder' in dirty, false);
eq('drops an infinite sleeve', 'sleeve' in dirty, false);
eq('drops a NaN inseam', 'inseam' in dirty, false);
eq('keeps the one honest value', Object.keys(dirty), ['neck']);

console.log('\n9. Confidence reflects the reference, not the model\'s optimism');
eq('eye is always low confidence', scale.confidenceFor({ referenceType: 'eye' }), 'low');
eq('a clean button solve is high confidence',
    scale.confidenceFor({ referenceType: 'button', button: { ligne: 30, errorMm: 0.1 } }), 'high');
eq('a sloppy button solve is medium confidence',
    scale.confidenceFor({ referenceType: 'button', button: { ligne: 30, errorMm: 1.4 } }), 'medium');

console.log('\n10. Parser: the shapes a model actually returns');
const goodReply = '```json\n' + JSON.stringify({
    reference_pixel_width: 62.5,
    button: { ligne: 30, mm: 19.05 },
    scale_factor: 0.3048,
    measurements: { height: 178, chest: 104, waist: 94, hip: 106, shoulder: 45, sleeve: 64, inseam: 0, neck: 40 },
    garment_visible: true,
    confidence: 'medium',
    note: 'Scaled from the blazer button.'
}) + '\n```';

const parsed = scale.parseAiResponse(goodReply, btn30);
eq('parses a fenced reply', parsed.measurements.chest, 104);
eq('drops the 0 inseam', 'inseam' in parsed.measurements, false);
eq('reports the button it used', parsed.button.ligne, 30);
eq('surfaces the note', parsed.note, 'Scaled from the blazer button.');

const proseReply = 'Sure! Here is the JSON you asked for:\n' +
    '{"scale_factor":0.31,"measurements":{"chest":102,"waist":0,"hip":0,"shoulder":44,"sleeve":0,"inseam":0,"neck":0},"garment_visible":true,"confidence":"medium","note":"ok"}' +
    '\nLet me know if you need anything else.';
const parsedProse = scale.parseAiResponse(proseReply, btn30);
eq('parses JSON buried in prose', parsedProse.measurements.chest, 102);
eq('keeps only the supported fields', Object.keys(parsedProse.measurements).sort(), ['chest', 'shoulder']);

const noButton = scale.parseAiResponse(JSON.stringify({
    reference_pixel_width: 0,
    scale_factor: 0,
    measurements: { chest: 100, waist: 0, hip: 0, shoulder: 0, sleeve: 0, inseam: 0, neck: 0 },
    garment_visible: false,
    confidence: 'low',
    note: 'The button is not visible.'
}), btnAuto);
eq('no button detected means no button reported', noButton.button, null);
eq('garment_visible false survives', noButton.garmentVisible, false);

// When the seller declared the size, that is ground truth -- the AI must not
// be allowed to talk them out of it.
const aiDisagrees = scale.parseAiResponse(JSON.stringify({
    reference_pixel_width: 70,
    button: { ligne: 32, mm: 20.32 },
    scale_factor: 0.29,
    measurements: { chest: 100, waist: 0, hip: 0, shoulder: 0, sleeve: 0, inseam: 0, neck: 0 },
    garment_visible: true,
    confidence: 'high',
    note: 'Wide button.'
}), btn30);
eq('the seller\'s declared 30L wins over the AI\'s 32L', aiDisagrees.button.ligne, 30);
eq('but the line and its residual are still recorded for the log',
    aiDisagrees.buttonDeclaredLigne, 30);
eq('the AI\'s own guess is kept alongside', aiDisagrees.buttonDetectedLigne, 32);

// A reply with no button block at all: recover it from the scale the AI used,
// so the seller still learns what the numbers rest on.
const noButtonBlock = scale.parseAiResponse(JSON.stringify({
    reference_pixel_width: 62.5,
    scale_factor: 0.3048,
    measurements: { chest: 104, waist: 0, hip: 0, shoulder: 0, sleeve: 0, inseam: 0, neck: 0 },
    garment_visible: true,
    confidence: 'medium',
    note: ''
}), btnAuto);
eq('recovers the ligne from pixel width x scale', noButtonBlock.button.ligne, 30);

console.log('\n11. Parser: malformed replies are errors, not empty results');
[
    ['empty string', ''],
    ['plain prose', 'I could not find a button in this photo.'],
    ['truncated JSON', '{"measurements": {"chest": 104'],
    ['broken JSON', '{this is not json at all}']
].forEach(([name, text]) => {
    let threw = false;
    try { scale.parseAiResponse(text, btn30); } catch (e) { threw = true; }
    check(`rejects ${name}`, threw);
});

// A reply that parses but says nothing useful must not masquerade as success.
const emptyReply = scale.parseAiResponse(JSON.stringify({
    reference_pixel_width: 0,
    scale_factor: 0,
    measurements: { chest: 0, waist: 0 },
    garment_visible: false,
    confidence: 'low',
    note: 'Nothing measurable.'
}), btnAuto);
eq('an all-zero reply yields no measurements', Object.keys(emptyReply.measurements).length, 0);

console.log('\n12. The prompt carries the facts the model needs');
const prompt = scale.buildPrompt(btn30);
check('prompt states the exact button size', prompt.includes('19.05 mm across'));
check('prompt explains doubling the flat chest width', /double it/.test(prompt));
check('prompt forbids guessing', /Do not guess/.test(prompt));
check('prompt asks for 0 when unsupported', /report 0/.test(prompt));
check('prompt asks for bare JSON', /Return ONLY a valid JSON object/.test(prompt));
check('prompt asks about visibility', /garment_visible/.test(prompt));

const eyePrompt = scale.buildPrompt(eye);
check('eye prompt states the pupil size', eyePrompt.includes('11.7 mm'));

console.log('\n13. Every measurement fits a garment tag payload');
// The point of this feature is to fill in the seller's garment tag without a
// tape measure. If a value cannot survive encodePayload, the handoff breaks.
const measurements = scale.normaliseMeasurements({ height: 178, chest: 104, waist: 94, hip: 106, shoulder: 45, sleeve: 64, neck: 40 });
const tag = Object.assign({ brandId: 12345, category: 'outerwear', size: 'L' }, measurements);
let payloadOk = true;
let payloadError = '';
try {
    const encoded = tags.encodePayload(tag);
    const decoded = tags.decodePayload(encoded);
    ['chest', 'waist', 'hip', 'shoulder', 'sleeve', 'neck'].forEach((f) => {
        if (decoded[f] !== measurements[f]) {
            payloadOk = false;
            payloadError = `${f}: ${measurements[f]} -> ${decoded[f]}`;
        }
    });
} catch (e) {
    payloadOk = false;
    payloadError = e.message;
}
check('measurements survive a round trip through the garment tag', payloadOk, payloadError);

console.log('\n14. Explanation text is honest about what it rests on');
const buttonExplain = scale.explain(measurements, btn30, { button: { ligne: 30, nominalMm: 19.05 } });
check('names the button size used', buttonExplain.includes('30L'));
check('states the button diameter', buttonExplain.includes('19.05 mm'));
check('counts the measurements', /6 measurements/.test(buttonExplain));

const eyeExplain = scale.explain(measurements, eye, {});
check('warns that an eye is a small reference', /rough guide/.test(eyeExplain));

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed === 0 ? 0 : 1);
