export default async function handler(req, res) {
  if (req.method!== 'POST') {
    return res.status(405).json({ error: 'Only POST' });
  }
  try {
    const body = req.body || {};
    const personImage = body.personImage || body.userPhotoBase64;
    const clothingArray = body.clothingPhotosBase64 || (body.clothingImage? [body.clothingImage] : []);
    const promptText = body.prompt || "Put this clothing on this person, keep face, body shape and background exactly same, photorealistic";

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ success: false, error: 'GEMINI_API_KEY not set in Vercel' });
    }
    if (!personImage) {
      return res.status(500).json({ success: false, error: 'person image is empty - body mismatch' });
    }

    const parts = [
      { text: promptText },
      { inline_data: { mime_type: "image/jpeg", data: personImage } }
    ];
    clothingArray.slice(0, 5).forEach(img => {
      if (img) parts.push({ inline_data: { mime_type: "image/jpeg", data: img } });
    });

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-preview-image-generation:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
        })
      }
    );

    const data = await geminiRes.json();

    if (!geminiRes.ok) {
      return res.status(500).json({ success: false, error: 'Gemini API error: ' + (data.error?.message || JSON.stringify(data)) });
    }

    let imageBase64 = null;
    const partsRes = data.candidates?.[0]?.content?.parts || [];
    for (const p of partsRes) {
      if (p.inlineData?.data) { imageBase64 = p.inlineData.data; break; }
      if (p.inline_data?.data) { imageBase64 = p.inline_data.data; break; }
    }

    if (!imageBase64) {
      return res.status(500).json({ success: false, error: 'Model returned no image', raw: JSON.stringify(data).slice(0, 1000) });
    }

    return res.status(200).json({ success: true, imageBase64: imageBase64 });

  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
