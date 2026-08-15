export default async function handler(req, res) {
  if (req.method!== 'POST') {
    return res.status(405).json({ error: 'Only POST' });
  }

  try {
    const { personImage, clothingImage, prompt } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: 'API Key not set in Vercel' });
    }

    // تماس به Gemini 2.0 Flash Image Generation
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-preview-image-generation:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt || "Put this clothing on this person, keep face, body shape and background exactly same, photorealistic, e-commerce style" },
              { inline_data: { mime_type: "image/jpeg", data: clothingImage } },
              { inline_data: { mime_type: "image/jpeg", data: personImage } }
            ]
          }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(500).json({ error: data });
    }

    // عکس ساخته شده رو برگردون
    const generatedImage = data.candidates[0].content.parts.find(p => p.inlineData)?.inlineData.data;

    return res.status(200).json({ image: generatedImage });

  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
