// Virtual try-on for the WearAI Android app.
// The app posts here: BackendApi.generateImage -> @POST("api/generate").
//
// REWRITTEN 2026-10-16.
//
// Two engines, tried in order:
//
//   1. FASHN v1.6 on fal.ai  (used when FAL_KEY is set — it is, in Production)
//      $0.075/image, 864x1296, COMMERCIAL LICENCE, and crucially it accepts
//      flat-lay product photos as well as on-model shots, and takes an explicit
//      garment category (tops / bottoms / one-pieces) so a pair of shorts is not
//      silently dropped.
//
//   2. The public IDM-VTON Space on Hugging Face — free, no key, but
//      non-commercial, single-garment, and noticeably weaker on flat-lay and
//      mirror-selfie inputs. Kept only as a fallback so the app still returns
//      something if fal.ai is unreachable.
//
// The original version called Replicate with three model URLs that no longer
// resolve (`cuuupid/idm-vton`, `yisol/idm-vton`, `fashn-ai/fashn-tryon`), which
// is why every request came back with
//   "Replicate: The specified version does not exist ..."
//
// Response contract is unchanged, so the app needs no rebuild:
//   success -> { success: true,  imageBase64, resultUrl }
//   failure -> { success: false, error }        (always HTTP 200)

const HF_SPACE = 'https://yisol-idm-vton.hf.space';
const HF_API = 'tryon';
const FAL_MODEL = 'fal-ai/fashn/tryon/v1.6';

// vercel.json gives pages/api/*.js a 60s budget. Stop short of it so the caller
// gets readable JSON instead of the function being killed mid-request.
const DEADLINE_MS = 52000;
const FAL_TIMEOUT_MS = 45000;
const UPLOAD_TIMEOUT_MS = 30000;
const CALL_TIMEOUT_MS = 20000;
const POLL_TIMEOUT_MS = 12000;
const POLL_INTERVAL_MS = 1500;
const POLL_MAX = 20;

// Fallback only. This string is NOT cosmetic: IDM-VTON's `garment_des` decides
// what the model thinks the garment IS. A previous value of
// "Short Sleeve Round Neck T-shirt" turned a black hoodie into a short-sleeve
// crop top. Keep it vague and let describeGarment() do the real work.
const DEFAULT_DESCRIPTION = 'clothing item';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Only POST allowed' });

  const startedAt = Date.now();
  const remaining = () => DEADLINE_MS - (Date.now() - startedAt);

  try {
    const body = req.body || {};
    const rawPerson = body.userPhotoBase64 || body.personImage || body.image;
    const clothes = Array.isArray(body.clothingPhotosBase64)
      ? body.clothingPhotosBase64.filter(Boolean)
      : [];
    const rawCloth = clothes[0] || body.clothingImage || body.cloth;

    if (!rawPerson || !rawCloth) {
      return res.status(200).json({ success: false, error: 'تصاویر ارسال نشدند.' });
    }

    // The app allows up to 3 garment photos. Both engines dress the person in
    // ONE garment per call, so the first is used; the rest are logged so the gap
    // is visible in the Vercel logs rather than silently ignored.
    if (clothes.length > 1) {
      console.log('[generate] received', clothes.length, 'garment photos; using the first only');
    }

    // Look at the garment before deciding anything. This is what makes the
    // result match the item the customer actually picked.
    const garment = await describeGarment(rawCloth);
    console.log('[generate] garment =', JSON.stringify(garment));

    const falKey = (process.env.FAL_KEY || '').trim();
    if (falKey) {
      const viaFal = await tryFal(falKey, rawPerson, rawCloth, garment, FAL_TIMEOUT_MS);
      if (viaFal.ok) {
        console.log('[generate] served by FASHN in', Date.now() - startedAt, 'ms');
        return res.status(200).json({ success: true, imageBase64: viaFal.imageBase64, resultUrl: viaFal.resultUrl });
      }
      console.error('[generate] FASHN failed, falling back to the free Space:', viaFal.error);
      if (remaining() < 20000) {
        return res.status(200).json({ success: false, error: viaFal.error });
      }
    }

    // ---- fallback: free public Space -------------------------------------
    const viaSpace = await trySpace(rawPerson, rawCloth, garment, remaining);
    if (!viaSpace.ok) {
      return res.status(200).json({ success: false, error: viaSpace.error });
    }
    console.log('[generate] served by the HF Space in', Date.now() - startedAt, 'ms');
    return res.status(200).json({ success: true, imageBase64: viaSpace.imageBase64, resultUrl: viaSpace.resultUrl });

  } catch (err) {
    return res.status(200).json({ success: false, error: `Backend: ${err.message}` });
  }
};

// ---------------------------------------------------------------------------
// Engine 1 — FASHN v1.6 on fal.ai
//
// Schema taken from https://fal.ai/models/fal-ai/fashn/tryon/v1.6/api, not
// guessed. fal.run is the synchronous endpoint, and both image fields accept a
// base64 data URI, so no separate upload step is needed.
// ---------------------------------------------------------------------------
async function tryFal(key, rawPerson, rawCloth, garment, timeoutMs) {
  const asDataUri = (raw, fallbackMime) => {
    if (/^data:/i.test(raw)) return raw;
    const mime = (raw.match(/^data:([^;]+);/) || [, fallbackMime])[1];
    return `data:${mime};base64,${raw}`;
  };

  try {
    const r = await fetchT(`https://fal.run/${FAL_MODEL}`, {
      method: 'POST',
      headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model_image: asDataUri(rawPerson, 'image/jpeg'),
        garment_image: asDataUri(rawCloth, 'image/jpeg'),
        category: garment.category || 'auto',
        mode: 'quality',
        garment_photo_type: 'auto',
        output_format: 'jpeg',
        num_samples: 1
      })
    }, timeoutMs);

    const text = await r.text();
    if (!r.ok) {
      return { ok: false, error: `FASHN (${r.status}): ${text.slice(0, 200)}` };
    }

    let data = null;
    try { data = JSON.parse(text); } catch { return { ok: false, error: 'FASHN: bad response' }; }

    const url = data && data.images && data.images[0] && data.images[0].url;
    if (!url) return { ok: false, error: 'FASHN: no image returned' };

    const img = await fetchT(url, {}, 20000);
    if (!img.ok) return { ok: false, error: 'FASHN: could not download the result' };

    return { ok: true, imageBase64: Buffer.from(await img.arrayBuffer()).toString('base64'), resultUrl: url };
  } catch (err) {
    return { ok: false, error: `FASHN: ${err.message}` };
  }
}

// ---------------------------------------------------------------------------
// Engine 2 — the free public IDM-VTON Space (fallback only)
//
// Every step was verified against the live Space. Two details that matter:
//   * the first input is a gr.ImageEditor, so it needs a {background, layers,
//     composite} object whose `background` is a FileData record — a bare base64
//     string is rejected with `event: error`
//   * the Space only accepts files it already knows about, so each image must be
//     pushed to /upload first
// ---------------------------------------------------------------------------
async function trySpace(rawPerson, rawCloth, garment, remaining) {
  try {
    const personPath = await uploadToSpace(rawPerson);
    const clothPath = await uploadToSpace(rawCloth);

    const callRes = await fetchT(`${HF_SPACE}/call/${HF_API}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [
          { background: fileData(personPath), layers: [], composite: null },
          fileData(clothPath),
          garment.description || DEFAULT_DESCRIPTION,
          true, // auto-generate the mask
          true, // auto-crop and resize the person to 3:4
          40,   // denoise steps, max is 40. At 20 a black hoodie washed out grey
                // and the sleeves came back short.
          1234  // seed
        ]
      })
    }, CALL_TIMEOUT_MS);

    if (callRes.status === 503) {
      return { ok: false, error: 'مدل در حال آماده‌سازی است. چند لحظه بعد دوباره تلاش کنید.' };
    }
    if (!callRes.ok) {
      return { ok: false, error: `Space: درخواست پذیرفته نشد (${callRes.status}).` };
    }

    const callData = await callRes.json().catch(() => ({}));
    if (!callData || !callData.event_id) {
      return { ok: false, error: 'Space: شناسه پردازش برنگشت.' };
    }

    const eventId = callData.event_id;
    let resultUrl = null;

    for (let i = 0; i < POLL_MAX && !resultUrl; i++) {
      if (remaining() < 14000) {
        return { ok: false, error: 'زمان پردازش به پایان رسید. دوباره تلاش کنید.' };
      }

      let text = '';
      try {
        const pollRes = await fetchT(`${HF_SPACE}/call/${HF_API}/${eventId}`, {}, POLL_TIMEOUT_MS);
        text = await pollRes.text();
      } catch (err) {
        // AbortError is expected while the job is queued; just ask again.
        if (err.name !== 'AbortError') throw err;
      }

      if (text.includes('event: error')) {
        return { ok: false, error: 'Space: پردازش ناموفق بود. عکس واضح‌تری امتحان کنید.' };
      }
      if (text.includes('event: complete')) {
        const m = /"url"\s*:\s*"(https?:\/\/[^"]+)"/.exec(text);
        if (m) resultUrl = m[1];
      }

      if (!resultUrl) await sleep(POLL_INTERVAL_MS);
    }

    if (!resultUrl) {
      return { ok: false, error: 'Space شلوغ است. کمی بعد دوباره تلاش کنید.' };
    }
    if (resultUrl.startsWith('/')) resultUrl = `${HF_SPACE}${resultUrl}`;

    const img = await fetchT(resultUrl, {}, UPLOAD_TIMEOUT_MS);
    if (!img.ok) return { ok: false, error: 'دانلود تصویر نتیجه ناموفق بود.' };

    return { ok: true, imageBase64: Buffer.from(await img.arrayBuffer()).toString('base64'), resultUrl };
  } catch (err) {
    return { ok: false, error: `Space: ${err.message}` };
  }
}

// ---------------------------------------------------------------------------
// Gemini looks at the garment photo and reports what it is.
//
// This is what stops the model dressing the customer in something similar
// instead of the item they chose, and it supplies the category FASHN needs so a
// pair of shorts is not treated as a top.
//
// Returns { description, category } — category is one of the values FASHN
// accepts, or null when we are unsure.
// ---------------------------------------------------------------------------
async function describeGarment(rawBase64) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) return { description: null, category: null };

  const clean = (s) => (s.includes('base64,') ? s.split('base64,')[1] : s);
  const mime = (rawBase64.match(/^data:([^;]+);/) || [, 'image/jpeg'])[1];

  const prompt =
    'Look at this garment photo and reply with ONLY a JSON object, no markdown:\n' +
    '{"description": "<the garment in under 25 words: type, sleeve length, fit, colour, any print>", ' +
    '"category": "<one of: tops, bottoms, one-pieces, auto>"}\n' +
    'Use "tops" for t-shirts, shirts, hoodies, sweaters, jackets. ' +
    'Use "bottoms" for trousers, jeans, shorts, skirts. ' +
    'Use "one-pieces" for dresses, jumpsuits, full-length robes. ' +
    'Be literal. Do not invent details you cannot see. Do not describe the person or background.';

  try {
    const res = await fetchT(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { inlineData: { mimeType: mime, data: clean(rawBase64) } }
            ]
          }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      },
      15000
    );

    if (!res.ok) return { description: null, category: null };

    const data = await res.json();
    const parts = data && data.candidates && data.candidates[0] &&
      data.candidates[0].content && data.candidates[0].content.parts;
    const text = parts && parts[0] && parts[0].text;
    if (!text) return { description: null, category: null };

    const parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
    const category = ['tops', 'bottoms', 'one-pieces', 'auto'].includes(parsed.category)
      ? parsed.category
      : null;

    return {
      description: parsed.description ? String(parsed.description).trim().slice(0, 300) : null,
      category
    };
  } catch (err) {
    return { description: null, category: null };
  }
}

function fileData(path) {
  return { path, url: null, meta: { _type: 'gradio.FileData' } };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// fetch with a hard timeout so a stalled connection can never eat the whole
// serverless invocation budget.
async function fetchT(url, opts = {}, ms = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Pushes one base64 image to the Space and returns the server-side path.
async function uploadToSpace(rawBase64) {
  const clean = (s) => (s.includes('base64,') ? s.split('base64,')[1] : s);
  const mime = (rawBase64.match(/^data:([^;]+);/) || [, 'image/jpeg'])[1];
  const ext = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[mime] || 'jpg';

  const form = new FormData();
  form.append('files', new Blob([Buffer.from(clean(rawBase64), 'base64')], { type: mime }), `upload.${ext}`);

  const res = await fetchT(`${HF_SPACE}/upload`, { method: 'POST', body: form }, UPLOAD_TIMEOUT_MS);
  const data = await res.json().catch(() => null);

  if (!res.ok || !Array.isArray(data) || !data[0]) {
    throw new Error(`upload failed (${res.status})`);
  }
  return data[0];
}
