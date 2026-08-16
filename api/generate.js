export default async function handler(req, res) {
  if (req.method!== 'POST') return res.status(405).json({ error: 'Only POST' });
  try {
    const { userPhotoBase64, clothingPhotosBase64, personImage, clothingImage } = req.body || {};
    const person = personImage || userPhotoBase64;
    const cloth = clothingPhotosBase64?.[0] || clothingImage;

    const QWEN_KEY = process.env.QWEN_API_KEY;
    if (!QWEN_KEY) return res.status(500).json({ success: false, error: 'QWEN_API_KEY not set' });
    if (!person ||!cloth) return res.status(400).json({ success: false, error: 'images missing' });

    // QwenCloud endpoint - OpenAI Compatible
    const resp = await fetch("https://dashscope-intl.aliyuncs.com/compatible-mode/v1/images/generations", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${QWEN_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "qwen-image-edit",
        prompt: "Put the clothing from the second image onto the person in the first image, keep face, body, background exactly same, photorealistic, 8k",
        images: [
          `data:image/jpeg;base64,${person}`,
          `data:image/jpeg;base64,${cloth}`
        ],
        n: 1,
        response_format: "b64_json"
      })
    });

    const data = await resp.json();
    if (!resp.ok) return res.status(500).json({ success: false, error: JSON.stringify(data).slice(0, 1500) });

    const b64 = data.data?.[0]?.b64_json || data.data?.[0]?.b64Json;
    if (!b64) return res.status(500).json({ success: false, error: 'No image from Qwen', raw: JSON.stringify(data).slice(0,1000) });

    return res.status(200).json({ success: true, imageBase64: b64 });

  } catch (e) {
    return res.status(500).json({ success: false, error: e.message });
  }
}
