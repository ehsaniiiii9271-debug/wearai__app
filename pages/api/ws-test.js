// TEMPORARY probe — delete after use.
// api.wavespeed.ai is unreachable from the dev machine, so this runs the
// comparison from Vercel instead. Takes two data URIs, uploads them to
// WaveSpeed, submits a FLUX 3 Klein edit task and returns the result as base64.

const WS = 'https://api.wavespeed.ai/api/v3';
const MODEL = 'wavespeed-ai/flux-3-klein-image-base/edit';

const DEFAULT_PROMPT =
  'Image 1 is a photograph of a person. Image 2 is a flat-lay product photo of a garment. ' +
  'Dress the person from image 1 in exactly the garment shown in image 2. Preserve the garment\'s ' +
  'colour, fabric, print, logo, neckline, sleeve length and cut exactly as in image 2. ' +
  'Keep the person\'s face, hair, body shape, pose, camera angle, background and lighting unchanged. ' +
  'Photorealistic result with natural fabric folds and shadows.';

function auth(key) {
  return { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
}

function parseDataUri(uri) {
  const m = /^data:([^;]+);base64,(.*)$/s.exec(String(uri || ''));
  if (!m) throw new Error('not a data URI');
  return { mime: m[1], buffer: Buffer.from(m[2], 'base64') };
}

async function uploadMedia(key, buffer, mime, filename) {
  const ticketRes = await fetch(`${WS}/media/uploads`, {
    method: 'POST',
    headers: auth(key),
    body: JSON.stringify({ filename, size: buffer.length })
  });
  const ticket = await ticketRes.json().catch(() => ({}));
  if (!ticketRes.ok) throw new Error(`upload ticket ${ticketRes.status}: ${JSON.stringify(ticket).slice(0, 200)}`);

  const upload = ticket?.data?.upload || {};
  if (!upload.url) throw new Error(`no upload url: ${JSON.stringify(ticket).slice(0, 200)}`);

  const headers = {};
  const raw = upload.headers;
  if (Array.isArray(raw)) {
    for (const h of raw) {
      if (Array.isArray(h) && h.length >= 2) headers[h[0]] = h[1];
      else if (h && h.name) headers[h.name] = h.value;
    }
  } else if (raw && typeof raw === 'object') {
    Object.assign(headers, raw);
  }
  if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
    headers['Content-Type'] = mime;
  }

  const put = await fetch(upload.url, { method: 'PUT', headers, body: buffer });
  if (!put.ok) throw new Error(`upload PUT ${put.status}: ${(await put.text()).slice(0, 200)}`);

  return ticket?.data?.download_url || upload.download_url || upload.publicUrl;
}

async function pollResult(key, id, deadline) {
  const paths = [`${WS}/predictions/${id}/result`, `${WS}/predictions/${id}`];
  let last = '';
  while (Date.now() < deadline) {
    for (const url of paths) {
      const r = await fetch(url, { headers: auth(key) });
      if (r.status === 404) continue;
      const j = await r.json().catch(() => ({}));
      const status = j?.data?.status || j?.status || '';
      last = status;
      if (['completed', 'succeeded', 'success'].includes(status)) {
        const out = j?.data?.outputs || j?.outputs || j?.data?.output || [];
        return { ok: true, url: Array.isArray(out) ? out[0] : out };
      }
      if (['failed', 'cancelled', 'timeout', 'deleted'].includes(status)) {
        return { ok: false, error: `task ${status}: ${JSON.stringify(j).slice(0, 200)}` };
      }
      break;
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  return { ok: false, error: `timed out (last status: ${last})` };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const key = String(req.headers['x-ws-key'] || process.env.WAVESPEED_API_KEY || '').trim();
  if (!key) return res.status(400).json({ error: 'missing key' });

  const started = Date.now();

  // Second call: the task already exists, just collect it. The Vercel function
  // budget is 60s and generation can take longer, so submit and collect are
  // separate invocations.
  if (req.body?.taskId) {
    try {
      const result = await pollResult(key, String(req.body.taskId), Date.now() + 45000);
      if (!result.ok) return res.status(502).json({ error: result.error, taskId: req.body.taskId });
      const img = await fetch(result.url);
      if (!img.ok) return res.status(502).json({ error: `download ${img.status}`, url: result.url });
      return res.status(200).json({
        success: true,
        ms: Date.now() - started,
        resultUrl: result.url,
        imageBase64: Buffer.from(await img.arrayBuffer()).toString('base64')
      });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  }

  try {
    const person = parseDataUri(req.body?.person);
    const cloth = parseDataUri(req.body?.cloth);

    const [personUrl, clothUrl] = [
      await uploadMedia(key, person.buffer, person.mime, 'person.jpg'),
      await uploadMedia(key, cloth.buffer, cloth.mime, 'garment.jpg')
    ];

    const submit = await fetch(`${WS}/${MODEL}`, {
      method: 'POST',
      headers: auth(key),
      body: JSON.stringify({
        prompt: String(req.body?.prompt || DEFAULT_PROMPT),
        images: [personUrl, clothUrl],
        resolution: '1k',
        output_format: 'jpeg'
      })
    });
    const submitted = await submit.json().catch(() => ({}));
    if (!submit.ok) {
      return res.status(502).json({ error: `submit ${submit.status}: ${JSON.stringify(submitted).slice(0, 300)}` });
    }

    const id = submitted?.data?.id || submitted?.id;
    if (!id) return res.status(502).json({ error: `no task id: ${JSON.stringify(submitted).slice(0, 300)}` });

    // Hand the id back instead of blocking on the result.
    return res.status(200).json({ success: true, stage: 'submitted', taskId: id, ms: Date.now() - started });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};
