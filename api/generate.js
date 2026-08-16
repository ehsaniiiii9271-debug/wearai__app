export default async function handler(req, res) {
  if (req.method!== 'POST') {
    return res.status(405).json({ error: 'Only POST' });
  }

  try {
    // اندروید userPhotoBase64 میفرسته، نسخه قدیمی personImage - هر دو رو ساپورت کن
    const body = req.body || {};
    const personImage = body.personImage || body.userPhotoBase64;
    const clothingImages = body.clothingPhotosBase64 || (body.clothingImage? [body.clothingImage] : []);
    const promptText = body.prompt || "Put this clothing on this person, keep face, body shape and background exactly same, photorealistic, e-commerce style";

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

    // این باگ اصلی بود - تو عکس if (apiKey) نوشته بودی!
    if (!apiKey) {
      return res.status(500).json({ error: 'API Key not set in Vercel' });
    }

    if (!personImage) {
      return res.status(400).json({ error: 'person image missing' });
    }

    // ساخت parts برای Gemini
    const parts = [
      { text: promptText },
      { inline_data: { mime_type: "image/jpeg", data: personImage } }
    ];

    for (const img of clothingImages) {
      if (img) {
        parts.push({ inline_data: { mime_type: "image/jpeg", data: img } });
      }
    }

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
      console.error("Gemini error:", JSON.stringify(data));
      return res.status(500).json({ success: false, error: data.error?.message || "Gemini API error", details: data });
    }

    // استخراج عکس برگشتی
    let imageBase64 = null;
    try {
      const candidate = data.candidates?.[0];
      const p = candidate?.content?.parts || [];
      for (const part of p) {
        if (part.inlineData?.data) {
          imageBase64 = part.inlineData.data;
          break;
        }
        if (part.inline_data?.data) {
          imageBase64 = part.inline_data.data;
          break;
        }
      }
    } catch (e) {}

    if (!imageBase64) {
      return res.status(500).json({ success: false, error: "Model did not return image", raw: data });
    }

    return res.status(200).json({ success: true, imageBase64 });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, error: err.message });
  }
}
