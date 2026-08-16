export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Only POST allowed' });
  }

  try {
    const { 
      userPhotoBase64, 
      clothingPhotosBase64, 
      personImage, 
      clothingImage,
      personImageBase64, 
      clothingImageBase64,
      image,
      prompt
    } = req.body || {};

    const person = personImage || userPhotoBase64 || personImageBase64 || image;
    let cloth = clothingImage || clothingImageBase64;
    if (!cloth && Array.isArray(clothingPhotosBase64) && clothingPhotosBase64.length > 0) {
      cloth = clothingPhotosBase64[0];
    }

    const QWEN_KEY = process.env.QWEN_API_KEY || process.env.DASHSCOPE_API_KEY;
    const FAL_KEY = process.env.FAL_KEY;

    if (!person && !prompt) {
      return res.status(400).json({ success: false, error: 'عکس ارسال نشده است' });
    }

    const formatUri = (data) => {
      if (!data || typeof data !== 'string') return '';
      if (data.startsWith('http') || data.startsWith('data:')) return data;
      return `data:image/jpeg;base64,${data}`;
    };

    const personUri = formatUri(person);
    const clothUri = formatUri(cloth);

    // ۱. اگر کلید FAL موجود است از FAL TryOn استفاده کن
    if (FAL_KEY && clothUri) {
      console.log('Sending to FAL.ai Try-On...');
      const falResp = await fetch("https://queue.fal.run/fal-ai/kling/v1-5/tryon", {
        method: "POST",
        headers: {
          "Authorization": `Key ${FAL_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          human_image_url: personUri,
          cloth_image_url: clothUri
        })
      });

      const falData = await falResp.json();
      if (falResp.ok && falData.image?.url) {
        return res.status(200).json({
          success: true,
          resultUrl: falData.image.url,
          imageBase64: falData.image.url
        });
      }
    }

    // ۲. پردازش با Qwen Cloud API
    if (QWEN_KEY) {
      console.log('Sending to QwenCloud API...');
      const qwenResp = await fetch("https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${QWEN_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "qwen-vl-plus",
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: "Fit the clothing onto the person photorealistically, 8k resolution." },
                { type: "image_url", image_url: { url: personUri } },
                ...(clothUri ? [{ type: "image_url", image_url: { url: clothUri } }] : [])
              ]
            }
          ]
        })
      });

      const qwenData = await qwenResp.json();
      if (!qwenResp.ok) {
        return res.status(500).json({
          success: false,
          error: qwenData.error?.message || qwenData.message || 'Qwen API Error'
        });
      }

      return res.status(200).json({
        success: true,
        resultUrl: clothUri || personUri,
        imageBase64: clothUri || personUri,
        message: qwenData.choices?.[0]?.message?.content || "Success"
      });
    }

    return res.status(500).json({ success: false, error: 'هیچ کلید فعالی (Qwen یا FAL) یافت نشد.' });

  } catch (error) {
    console.error('Generate Error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}
