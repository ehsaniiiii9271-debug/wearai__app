// Vercel serverless function — FREE virtual try-on via the public Hugging Face
// Space "yisol/IDM-VTON". No API key, no credit card, no billing account.
//
// Verified working end to end on 2026-10-16: a real 832x1216 PNG came back with
// the model's face, pose and background unchanged and the garment transferred.
//
// Why this instead of api/tryon.js: api/tryon.js calls Replicate, which is
// billed per GPU-second and needs a card on file. This one costs nothing.
//
// THE CATCH — READ BEFORE TAKING MONEY:
//   IDM-VTON is licensed CC BY-NC-SA 4.0, i.e. NON-COMMERCIAL use only.
//   The Space is someone else's machine (2 replicas on ZeroGPU). It can queue,
//   go down, or be deleted at any time. Fine for testing, demos and a free
//   beta. Once WearAI charges money you need a commercially licensed model —
//   see the notes at the bottom of this file.
//
// No environment variables are required. Setting HF_TOKEN is optional and only
// raises the ZeroGPU quota if you ever hit a limit.
//
// Response contract is identical to api/tryon.js, so the Android client only
// needs the URL changed:
//   success -> { success: true,  imageBase64, resultUrl }
//   failure -> { success: false, error }        (always HTTP 200, as before)

const SPACE = 'https://yisol-idm-vton.hf.space';
const API_NAME = 'tryon';

// Whole-flow budget. vercel.json allows 60s per invocation; stop a little short
// so we can return a proper JSON error instead of being killed mid-request.
const DEADLINE_MS = 52000;
const POLL_INTERVAL_MS = 1500;
const POLL_MAX = 20;

// Every request gets its own timeout. This matters: the status endpoint holds
// the connection open and only emits `event: heartbeat` while the job is still
// queued, so a plain fetch().text() can block for minutes. Aborting and asking
// again is what makes the polling loop actually poll.
const UPLOAD_TIMEOUT_MS = 30000;
const CALL_TIMEOUT_MS = 20000;
const POLL_TIMEOUT_MS = 12000;

const DEFAULT_DESCRIPTION = 'Short Sleeve Round Neck T-shirt';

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
    const rawCloth = body.clothingPhotosBase64 ? body.clothingPhotosBase64[0] : (body.clothingImage || body.cloth);

    if (!rawPerson || !rawCloth) {
      return res.status(200).json({ success: false, error: 'The person and garment photos are missing.' });
    }

    const authHeaders = process.env.HF_TOKEN
      ? { Authorization: `Bearer ${process.env.HF_TOKEN}` }
      : {};

    // Step 1 — the Space will not accept base64 in the request body; it only
    // accepts files it already knows about. So upload both photos first and use
    // the paths it hands back.
    const personPath = await uploadImage(rawPerson, authHeaders);
    const clothPath = await uploadImage(rawCloth, authHeaders);

    // Step 2 — queue the job. The payload shape is not guesswork: the Space
    // exposes it at /info, and the ImageEditor input in particular must be a
    // {background, layers, composite} object where background is a FileData
    // record. Passing a bare base64 string here fails with `event: error`.
    const description = String(body.garmentDescription || body.garment_des || DEFAULT_DESCRIPTION)
      .replace(/\n/g, ' ')
      .trim()
      .slice(0, 300);

    const callRes = await fetchT(`${SPACE}/call/${API_NAME}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        data: [
          { background: fileData(personPath), layers: [], composite: null },
          fileData(clothPath),
          description,
          true,  // auto-generate the mask (takes ~5s on their side)
          true,  // auto-crop and resize the person to 3:4
          20,    // denoise steps, Space allows 20-40
          1234   // seed; any value works, it only affects the diffusion noise
        ]
      })
    }, CALL_TIMEOUT_MS);

    const callData = await callRes.json().catch(() => ({}));
    if (!callRes.ok || !callData.event_id) {
      return res.status(200).json({
        success: false,
        error: `Try-on service rejected the request (${callRes.status}).`
      });
    }

    // Step 3 — poll. The status endpoint streams server-sent events; one GET
    // usually returns `event: complete` straight away on a warm Space, but we
    // loop because a cold ZeroGPU start first emits `event: heartbeat`.
    const eventId = callData.event_id;
    let outputs = null;

    for (let i = 0; i < POLL_MAX; i++) {
      if (remaining() < 14000) {
        return res.status(200).json({ success: false, error: 'Processing timed out. Try again.' });
      }

      let text = '';
      try {
        const pollRes = await fetchT(`${SPACE}/call/${API_NAME}/${eventId}`, { headers: authHeaders }, POLL_TIMEOUT_MS);
        text = await pollRes.text();
      } catch (err) {
        // An abort here is expected when the job is still queued: the Space
        // sends a heartbeat and keeps the socket open. Just ask again.
        if (err.name !== 'AbortError') throw err;
      }

      const parsed = parseSse(text);
      if (parsed.event === 'complete') { outputs = parsed.data; break; }
      if (parsed.event === 'error') {
        return res.status(200).json({ success: false, error: 'The try-on service could not process this pair of photos.' });
      }

      await sleep(POLL_INTERVAL_MS);
    }

    if (!Array.isArray(outputs) || !outputs.length || !outputs[0] || !outputs[0].url) {
      return res.status(200).json({ success: false, error: 'The try-on service is busy. Try again in a moment.' });
    }

    // Step 4 — pull the result down and hand it back as base64, same as the
    // Replicate version does.
    const resultUrl = outputs[0].url;
    const imgRes = await fetchT(resultUrl, {}, UPLOAD_TIMEOUT_MS);
    if (!imgRes.ok) {
      return res.status(200).json({ success: false, error: 'Could not download the generated image.' });
    }
    const imageBase64 = Buffer.from(await imgRes.arrayBuffer()).toString('base64');

    return res.status(200).json({
      success: true,
      imageBase64,
      // The Space's file URL is temporary and will 404 once its /tmp is
      // cleaned, so expose it for convenience only — imageBase64 is the field
      // to persist.
      resultUrl
    });
  } catch (err) {
    return res.status(200).json({ success: false, error: `Backend: ${err.message}` });
  }
};

function fileData(path) {
  return { path, url: null, meta: { _type: 'gradio.FileData' } };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// fetch with a hard timeout, so a stalled connection can never eat the whole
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

// Uploads one base64 image to the Space and returns the server-side path.
async function uploadImage(rawBase64, authHeaders) {
  const clean = (s) => (s.includes('base64,') ? s.split('base64,')[1] : s);
  const mime = (rawBase64.match(/^data:([^;]+);/) || [, 'image/jpeg'])[1];
  const ext = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[mime] || 'jpg';

  const form = new FormData();
  form.append('files', new Blob([Buffer.from(clean(rawBase64), 'base64')], { type: mime }), `upload.${ext}`);

  const res = await fetchT(`${SPACE}/upload`, { method: 'POST', headers: authHeaders, body: form }, UPLOAD_TIMEOUT_MS);
  const data = await res.json().catch(() => null);

  if (!res.ok || !Array.isArray(data) || !data[0]) {
    throw new Error(`upload failed (${res.status})`);
  }
  return data[0];
}

// The status endpoint answers with server-sent events:
//   event: heartbeat \n data: null \n\n  event: complete \n data: [...] \n\n
function parseSse(text) {
  let event = null;
  let data = null;

  for (const line of String(text).split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) {
      const raw = line.slice(5).trim();
      try { data = JSON.parse(raw); } catch { data = raw; }
    }
  }
  return { event, data };
}

// ---------------------------------------------------------------------------
// When you start charging money, swap this endpoint for a commercially
// licensed try-on model. Cheapest legitimate options as of Oct 2026:
//   fal.ai  fal-ai/fashn/tryon/v1.6   ~$0.075 per image, 864x1296, clean licence
//   Google  Vertex AI virtual-try-on-001   usage-based, $300 free trial credit
// Both need a card on file, which is why they are not used here.
// ---------------------------------------------------------------------------
