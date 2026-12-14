/**
 * Measuring a garment from its buttons.
 *
 * The problem: a brand photographs a model wearing a coat in a studio with no
 * ruler, no AA battery, no A4 sheet in frame. The existing `/api/measure`
 * scanner needs one of those objects to establish scale, so on this kind of
 * photo it can do nothing. The garment tag (lib/garment-tag.js) solves the
 * reverse direction -- it lets a seller *state* the measurements -- but only if
 * the seller already knows them.
 *
 * This module closes that gap using an object that is already in the picture:
 * the buttons. Sewing buttons are sold in an internationally standardised
 * "ligne" system, one ligne = 0.635 mm. A 30L blazer button is 19.05 mm and a
 * 20L pocket button is 12.70 mm, in every country, on every garment, with a
 * tolerance of roughly +/- 0.3 mm on a good button. That is a real-world scale
 * reference the AI can recognise without being told to look for it.
 *
 * The maths below is the honest part of this feature and is deliberately kept
 * apart from the prompt, so it can be tested without an API key.
 *
 * What it is NOT: a precision instrument. Button size gives scale; the AI still
 * has to find the garment's edges in pixels, and that is where the error lives.
 * `confidenceFor` says so out loud rather than pretending to three decimal
 * places.
 */

/**
 * Standard button sizes, in lignes. One ligne (L) is 0.635 mm, a unit that
 * predates the metric system and never went away -- it is still how buttons are
 * sold, which is why it is reliable.
 */
const BUTTON_LIGNES = [14, 16, 18, 20, 22, 24, 27, 28, 30, 32, 34, 36, 40, 44, 45, 54];

/** 1 ligne = 1/40 inch = 0.635 mm exactly. */
const MM_PER_LIGNE = 0.635;

/** A button measured off a photo is worth about this much, in millimetres. */
const BUTTON_TOLERANCE_MM = 0.35;

/**
 * Objects whose real size is fixed by a standard, so a photo of one gives a
 * scale. These are what a buyer or a small brand actually has on the table;
 * buttons and pupils cover the studio photos that have none of them.
 */
const PHYSICAL_REFERENCES = {
    battery_aa: {
        mm: 50.5,
        label: 'AA battery (50.5 mm long)',
        toleranceMm: 0.6,
        hint: 'an AA battery, which is exactly 50.5 mm long and 14.5 mm across -- ' +
            'measure the long side, it is the more accurate one'
    },
    ruler_30cm: {
        mm: 300,
        label: '30 cm ruler (300 mm)',
        toleranceMm: 2,
        hint: 'a 30 cm ruler, which is exactly 300 mm from end to end'
    },
    a4_paper: {
        mm: 297,
        label: 'A4 paper (297 mm long edge)',
        toleranceMm: 2,
        hint: 'a sheet of A4 paper, which is exactly 297 mm by 210 mm -- use the 297 mm edge'
    }
};

/**
 * Where each standard button size realistically appears. This is a prior, not a
 * rule: it lets the solver prefer 30L on a blazer over 54L, which stops a
 * slightly-too-large edge estimate from snapping to a decorative button.
 */
const BUTTON_USAGE = {
    14: 'thin blouse',
    16: 'standard men\'s shirt',
    18: 'dress shirt',
    20: 'shirt / pocket',
    22: 'cotton trousers',
    24: 'chinos / shorts',
    27: 'jeans',
    28: 'heavy denim',
    30: 'blazer',
    32: 'wool coat',
    34: 'sport coat',
    36: 'light jacket',
    40: 'long overcoat',
    44: 'very long overcoat',
    45: 'wool overcoat',
    54: 'large decorative button'
};

/**
 * Headline measurements on a child's eye -- 24 mm in an adult, 21 mm in a small
 * child (the "kiddie" rule of thumb). Present so a brand photographing a child
 * model can still get scale when there is no button. It is a weaker reference
 * than a button and `confidenceFor` treats it as such.
 */
const EYE_PUPIL_MM = 11.7;

/** Names as they reach the API, so a typo cannot silently become a button. */
const REFERENCES = {
    button: { label: 'Button', mmPerUnit: MM_PER_LIGNE, unitLabel: 'L (ligne)' },
    eye: { label: 'Eye pupil', mmPerUnit: 1, unitLabel: 'millimetre' },
    battery_aa: { label: 'AA battery', mmPerUnit: 1, unitLabel: 'millimetre' },
    ruler_30cm: { label: '30 cm ruler', mmPerUnit: 1, unitLabel: 'millimetre' },
    a4_paper: { label: 'A4 paper', mmPerUnit: 1, unitLabel: 'millimetre' }
};

/**
 * Rounds to 0.01 mm. Plain `Math.round(x * 100) / 100` rounds half away from
 * zero, and floating point puts several of the exact table values -- 27L is
 * 17.145 mm, 45L is 28.575 mm -- a hair below the half, so they would come back
 * as 17.15 and 28.58. Buttons are toleranced in hundredths of a millimetre, and
 * 27L is universally quoted as 17.14 mm, so the half is rounded down here. The
 * correction is 1e-9 of a millimetre, far below measurement noise.
 */
function round2(value) {
    const scaled = Number(value) * 100;
    return Math.round(scaled + scaled * 1e-9) / 100;
}

function ligneToMm(ligne) {
    return round2(Number(ligne) * MM_PER_LIGNE);
}

function mmToLigne(mm) {
    return Math.round(Number(mm) / MM_PER_LIGNE);
}

/**
 * Given a measured button diameter in millimetres, the most likely standard
 * size. Returns the nearest ligne plus the residual, so the caller can see how
 * good the guess was -- a 45L button that solves to 44.8L is convincing; one
 * that solves to 35.4L means the edge estimate is wrong, and saying "36L" with
 * no caveat would be a lie.
 */
function solveButton(mm) {
    const value = Number(mm);
    if (!Number.isFinite(value) || value <= 0) {
        throw new Error(`Button size must be a positive number of millimetres, got ${JSON.stringify(mm)}.`);
    }

    let best = null;
    BUTTON_LIGNES.forEach((ligne) => {
        const nominal = ligneToMm(ligne);
        const error = Math.abs(nominal - value);
        if (!best || error < best.errorMm) {
            best = { ligne, nominalMm: nominal, errorMm: Math.round(error * 100) / 100, usage: BUTTON_USAGE[ligne] };
        }
    });

    return best;
}

/**
 * Scale, in millimetres per pixel, from a reference object that is `pixels`
 * long on screen and `mm` long in the world.
 */
function scaleFromReference(pixels, mm) {
    const px = Number(pixels);
    const real = Number(mm);
    if (!Number.isFinite(px) || px <= 0) {
        throw new Error(`Reference length must be a positive pixel count, got ${JSON.stringify(pixels)}.`);
    }
    if (!Number.isFinite(real) || real <= 0) {
        throw new Error(`Reference size must be a positive millimetre value, got ${JSON.stringify(mm)}.`);
    }
    return real / px;
}

/**
 * Turns a reference object's real size into the numbers a prompt can state
 * outright. Because the size is known before the AI looks at anything, the
 * prompt never has to say "guess the scale" -- it says "this button is 19.05 mm
 * across", and the model divides.
 */
/**
 * "Just work it out." The buyer should not have to tell the app which object is
 * in the photo -- the app should look, prefer the most accurate reference it can
 * actually see, and say which one it used.
 */
const AUTO_REFERENCE = {
    type: 'auto',
    ligne: null,
    mm: null,
    label: 'automatic (best reference found in the photo)',
    usage: 'whatever known-size object is visible',
    toleranceMm: 1,
    hint: 'a ruler of ANY length (read the number printed at its far end -- a 20 cm ruler is ' +
        '200 mm, a 30 cm ruler is 300 mm; never assume 30 cm), an AA battery (50.5 mm), a sheet ' +
        'of A4 paper (297 mm), a button on the garment (standard ligne sizes), or, only as a ' +
        'last resort, the model\'s pupil (about 11.7 mm)'
};

function referenceFrom(referenceType, options = {}) {
    if (referenceType === 'auto') {
        // A merchant usually owns one ruler and uses it every time. Telling the
        // model its exact length removes the one thing it cannot do on a small
        // photo: read the number printed at the end. Unset by default, so
        // nothing changes unless it is configured.
        const known = Number(process.env.TRYON_REFERENCE_MM);
        if (Number.isFinite(known) && known > 0) {
            return {
                ...AUTO_REFERENCE,
                mm: known,
                hint: `a ruler exactly ${known} mm long (its length is known: do not try to read ` +
                    'the printed number), an AA battery (50.5 mm), a sheet of A4 paper (297 mm), ' +
                    'a button on the garment, or the model\'s pupil (about 11.7 mm)'
            };
        }
        return { ...AUTO_REFERENCE };
    }

    const physical = PHYSICAL_REFERENCES[referenceType];
    if (physical) {
        return {
            type: referenceType,
            ligne: null,
            mm: physical.mm,
            label: physical.label,
            usage: 'held in frame beside the garment',
            toleranceMm: physical.toleranceMm,
            hint: physical.hint
        };
    }

    if (referenceType === 'button') {
        const ligne = options.ligne === undefined || options.ligne === null || options.ligne === ''
            ? null
            : Number(options.ligne);

        if (ligne !== null) {
            if (!BUTTON_LIGNES.includes(ligne)) {
                throw new Error(
                    `Unknown button size ${ligne}L. Standard sizes are: ${BUTTON_LIGNES.map((l) => l + 'L').join(', ')}.`
                );
            }
            return {
                type: 'button',
                ligne,
                mm: ligneToMm(ligne),
                label: `${ligne}L button`,
                usage: BUTTON_USAGE[ligne],
                // The seller told us the size, so the only error left is the
                // AI's edge detection -- better than making it guess the size
                // as well.
                toleranceMm: BUTTON_TOLERANCE_MM,
                hint: `a size ${ligne}L button, which is exactly ${ligneToMm(ligne)} mm across`
            };
        }

        // Size unknown: the AI should read it off the garment and report it.
        return {
            type: 'button',
            ligne: null,
            mm: null,
            label: 'button (size to be detected)',
            usage: null,
            toleranceMm: BUTTON_TOLERANCE_MM,
            hint: 'a button. Identify its size from the standard ligne system ' +
                `(${BUTTON_LIGNES.map((l) => l + 'L=' + ligneToMm(l) + 'mm').join(', ')}) from the garment type`
        };
    }

    if (referenceType === 'eye') {
        return {
            type: 'eye',
            ligne: null,
            mm: EYE_PUPIL_MM,
            label: 'eye (pupil)',
            usage: 'head/portrait visible in frame',
            // A pupil in a photograph is a handful of pixels, so the relative
            // error here is much worse than a button's.
            toleranceMm: 0.9,
            hint: `the model's eye. An adult pupil is about ${EYE_PUPIL_MM} mm across ` +
                '(24 mm in a large adult, 21 mm in a small child)'
        };
    }

    throw new Error(`Unknown reference ${JSON.stringify(referenceType)}. Expected "button" or "eye".`);
}

/** The measurements this feature reports that lib/garment-tag.js also stores. */
const TAG_FIELDS = ['chest', 'waist', 'hip', 'shoulder', 'sleeve', 'inseam', 'neck'];

/** The fields the API will report on, height included. */
const OUTPUT_FIELDS = ['height'].concat(TAG_FIELDS);

/**
 * Normalises an AI measurement response into the shape the seller form and the
 * garment tag expect. Two jobs:
 *
 *   - it never returns a plausible-looking number for a field the AI was not
 *     confident about (the prompt asks for 0 there, and 0 survives as absent);
 *   - it drops anything out of human range, so a hallucinated 900 cm chest
 *     cannot reach the tag, which would silently poison a try-on.
 */
function normaliseMeasurements(raw = {}, options = {}) {
    const limit = Number(options.limit) || 255; // one payload byte in garment-tag
    const out = {};

    TAG_FIELDS.concat(['height']).forEach((field) => {
        const n = Number(raw[field]);
        if (!Number.isFinite(n) || n <= 0) return;
        if (n > limit) return;
        out[field] = Math.round(n);
    });

    return out;
}
/**
 * How much to trust a result. Deliberately blunt: "low" is a normal outcome
 * here, not a failure, and the UI shows the caveat rather than hiding it.
 */
function confidenceFor({ referenceType, button } = {}) {
    if (referenceType === 'eye') return 'low';
    if (referenceType === 'auto') return 'medium';
    // A ruler or an A4 sheet is a better scale than any button, but the garment
    // edges are still found in pixels, so this stays medium rather than high.
    if (PHYSICAL_REFERENCES[referenceType]) return 'medium';
    if (button && button.ligne !== null && button.errorMm !== undefined && button.errorMm <= 0.4) return 'high';
    if (referenceType === 'button') return 'medium';
    return 'low';
}

/**
 * A sentence a seller can read, describing what the numbers rest on. This is
 * shown in the UI next to the measurements precisely so a seller cannot mistake
 * this for a tape measure.
 */
function explain(measurements, reference, options = {}) {
    const button = options.button || null;
    const parts = [];

    // The reference decides what the numbers rest on, not whatever button block
    // the model happened to include. An eye-based scale explained as "scaled
    // from an 18L button" is a lie the seller would act on.
    const physical = reference && PHYSICAL_REFERENCES[reference.type];
    if (physical) {
        parts.push(`Scaled from ${physical.label} in the photo`);
    } else if (reference && reference.type === 'auto') {
        parts.push('Scaled from the known-size object found in the photo');
    } else if (reference && reference.type === 'eye') {
        parts.push(`Scaled from the model's eye (pupil about ${EYE_PUPIL_MM} mm)`);
    } else if (button && button.ligne !== null) {
        parts.push(`Scaled from a ${button.ligne}L button (${button.nominalMm} mm across)`);
    } else {
        parts.push('Scaled from the button detected in the photo');
    }

    const count = Object.keys(measurements || {}).length;
    parts.push(count
        ? `${count} measurement${count === 1 ? '' : 's'} read off the garment`
        : 'no measurements could be read reliably');

    if (reference && reference.type === 'eye') {
        parts.push('an eye is a small reference, so treat these numbers as a rough guide');
    }

    return parts.join('; ') + '.';
}

/**
 * The measurement prompt. Written the way the rest of the app writes prompts
 * (see pages/api/measure.js): the reference object's real size is stated as a
 * fact, the AI is told not to guess, and the response is a bare JSON object.
 */
function buildPrompt(reference) {
    const isPhysical = !!PHYSICAL_REFERENCES[reference.type];
    const opening = reference.type === 'auto'
        ? `Find the most reliable known-size object in this photo and use it as the scale. ` +
          `In order of preference: ${reference.hint}. Report which one you used.`
        : isPhysical
            ? `The photo contains ${reference.hint}. Use it to establish the scale.`
            : `There is no ruler, no battery and no sheet of paper in this photo, so the scale reference is ${reference.hint}.`;

    return `You are measuring a garment worn by a model in a photograph, for a virtual try-on system. ` +
        `${opening}

Your tasks:
1. Locate the reference object. Check the edges and corners of the frame first: in a flat-lay
   photo a ruler or a battery is usually laid beside the garment, not in the middle.
   If it is a ruler, READ the number printed at its far end and use that as its true length.
   A ruler states its own size; do not assume a length.
   Then measure that object's length in pixels.
2. Compute the scale: millimetres per pixel, using the reference size you read in step 1.
3. Using that scale, measure the GARMENT (not the model's body):
   - chest: the garment's chest circumference. Take the width of the garment across the chest at the underarm and double it.
   - waist: the garment's waist circumference, measured the same way at the narrowest point.
   - hip: the garment's hip circumference, measured the same way at the widest point.
   - shoulder: shoulder-to-shoulder width of the garment, taken as the distance between the shoulder seams.
   - sleeve: the sleeve length from the shoulder seam to the cuff, along the outside of the arm.
   - inseam: for trousers only, the inside leg from the crotch seam to the hem.
   - neck: the garment's collar circumference.
   - height: the model's height in centimetres, estimated from head to feet.
4. If the reference object is not clearly visible, or a garment edge is hidden (an arm across the chest, a tightly folded garment, a cropped photo), report 0 for the measurements you cannot support. Do not guess and do not fill in a plausible number.

Return ONLY a valid JSON object, with no text before or after it:
{
  "reference_pixel_width": 62.5,
  "reference_used": "ruler_30cm",
  "button": { "ligne": 30, "mm": 19.05 },
  "scale_factor": 0.305,
  "measurements": {
    "height": 178,
    "chest": 104,
    "waist": 94,
    "hip": 106,
    "shoulder": 45,
    "sleeve": 64,
    "inseam": 0,
    "neck": 40
  },
  "garment_visible": true,
  "confidence": "medium",
  "note": "One sentence on what the numbers rest on and what is uncertain."
}`;
}

/** Reads the AI's reply. Tolerates fenced code blocks and surrounding prose. */
function parseAiResponse(responseText, reference) {
    const cleaned = String(responseText || '')
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim();

    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) {
        throw new Error('The AI response was not valid JSON.');
    }

    let parsed;
    try {
        parsed = JSON.parse(cleaned.slice(start, end + 1));
    } catch (error) {
        throw new Error('The AI response was not valid JSON.');
    }

    const num = (v) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
    };

    // The AI reports which button size it found. There are two ways to learn it
    // and they are kept apart, because when they disagree the disagreement is
    // the interesting part: it means the AI measured the button's edge badly,
    // which is exactly the error that would throw the scale off.
    let buttonDetectedLigne = null;
    let buttonDetected = null;

    // ligne 0 means the model looked and found no button. Treat it as absent
    // rather than feeding 0 mm into solveButton, which throws.
    const reportedLigne = Number(parsed.button?.ligne);
    if (parsed.button && Number.isFinite(reportedLigne) && reportedLigne > 0) {
        buttonDetectedLigne = Number(parsed.button.ligne);
        buttonDetected = solveButton(num(parsed.button.mm) || ligneToMm(reportedLigne));
    } else if (num(parsed.reference_pixel_width) > 0 && num(parsed.scale_factor) > 0) {
        // The model omitted the button block but did report a scale. Scale is
        // millimetres per pixel, so the reference's real width is its pixel
        // width multiplied by it. Recovering the size this way costs nothing
        // and means the seller is always told what the numbers rest on.
        buttonDetected = solveButton(num(parsed.reference_pixel_width) * num(parsed.scale_factor));
        buttonDetectedLigne = buttonDetected.ligne;
    }

    // When the seller declared the size, that wins -- it is the only ground
    // truth available, and it is the one number the AI cannot get wrong.
    const declaredLigne = reference && reference.type === 'button' ? reference.ligne : null;
    let button = null;

    if (declaredLigne !== null && declaredLigne !== undefined) {
        button = {
            ligne: declaredLigne,
            nominalMm: reference.mm,
            errorMm: buttonDetectedLigne === declaredLigne
                ? (buttonDetected ? buttonDetected.errorMm : 0)
                : null,
            usage: reference.usage
        };
    } else if (buttonDetected) {
        button = buttonDetected;
    }

    const measurements = normaliseMeasurements(parsed.measurements, { limit: 255 });

    // If the AI named a different size from the one the seller declared, the
    // edge estimate is suspect. Drop the claim of high confidence rather than
    // presenting a confident number built on a disagreement.
    let confidence = ['high', 'medium', 'low'].includes(parsed.confidence)
        ? parsed.confidence
        : confidenceFor({ referenceType: reference && reference.type, button });

    const disagrees = declaredLigne !== null && declaredLigne !== undefined &&
        buttonDetectedLigne !== null && buttonDetectedLigne !== declaredLigne;
    if (disagrees && confidence === 'high') confidence = 'medium';

    // The model likes to answer "medium". It has no idea that an 11.7 mm pupil
    // is a weak reference, so cap it here rather than trust the self-report.
    if (reference && reference.type === 'eye' && confidence !== 'low') confidence = 'low';

    return {
        referencePixelWidth: num(parsed.reference_pixel_width),
        scaleFactor: num(parsed.scale_factor),
        button,
        buttonDeclaredLigne: declaredLigne === undefined ? null : declaredLigne,
        buttonDetectedLigne,
        buttonDisagrees: disagrees,
        measurements,
        garmentVisible: parsed.garment_visible !== false,
        confidence,
        note: typeof parsed.note === 'string' ? parsed.note : '',
        explain: explain(measurements, reference, { button })
    };
}

module.exports = {
    BUTTON_LIGNES,
    MM_PER_LIGNE,
    BUTTON_TOLERANCE_MM,
    BUTTON_USAGE,
    EYE_PUPIL_MM,
    PHYSICAL_REFERENCES,
    REFERENCES,
    TAG_FIELDS,
    ligneToMm,
    mmToLigne,
    solveButton,
    scaleFromReference,
    referenceFrom,
    normaliseMeasurements,
    confidenceFor,
    explain,
    buildPrompt,
    parseAiResponse
};
