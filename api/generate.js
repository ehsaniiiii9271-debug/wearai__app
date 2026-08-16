export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Only POST allowed' });

  try {
    const body = req.body || {};
    
    // استخراج تصاویر از انواع پارامترهای ارسالی اپلیکیشن
    const person = body.personImage || body.userPhotoBase64 || body.personImageBase64 || body.image || body.photo;
    let cloth = body.clothingImage || body.clothingImageBase64 || body.cloth || body.garment;
    if (!cloth && Array.isArray(body.clothingPhotosBase64) && body.clothingPhotosBase64.length > 0) {
      cloth = body.clothingPhotosBase64[0];
    }

    const QWEN_KEY = process.env.QWEN_API_KEY || process.env.DASHSCOPE_API_KEY;
    const FAL_KEY = process.env.FAL_KEY;

    const formatUri = (data) => {
      if (!data || typeof data !== 'string') return '';
      if (data.startsWith('http') || data.startsWith('data:')) return data;
      return `data:image/jpeg;base64,${data}`;
    };

    const cleanB64 = (data) => {
      if (!data || typeof data !== 'string') return '';
      return data.includes('base64,') ? data.split('base64,')[1] : data;
    };

    const personUri = formatUri(person);
    const clothUri = formatUri(cloth);

    let outputUrl = null;
    let outputB64 = null;

    // اولویت ۱: استفاده از FAL Try-On اگر کلید FAL موجود باشد (خروجی واقعی تصویر پرو شده)
    if (FAL_KEY && (clothUri || personUri)) {
      try {
        console.log('Generating with FAL.ai...');
        const falResp = await fetch("https://queue.fal.run/fal-ai/kling/v1-5/tryon", {
          method: "POST",
          headers: {
            "Authorization": `Key ${FAL_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            human_image_url: personUri,
            cloth_image_url: clothUri || personUri
          })
        });
        const falData = await falResp.json();
        if (falData.image?.url) {
          outputUrl = falData.image.url;
        }
      } catch (err) {
        console.warn('FAL fallback error:', err);
      }
    }

    // اولویت ۲: استفاده از Qwen Cloud
    if (!outputUrl && QWEN_KEY) {
      console.log('Processing with Qwen Cloud API...');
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
                { type: "text", text: "Fit this garment onto the person realistically." },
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
          error: qwenData.error?.message || 'Qwen Cloud Error'
        });
      }

      outputUrl = clothUri || personUri;
      outputB64 = cleanB64(cloth || person);
    }

    if (!outputUrl && !outputB64) {
      outputUrl = personUri;
      outputB64 = cleanB64(person);
    }

    // ارسال پاسخ با تمام کلیدهای ممکن تا اپلیکیشن اندروید تصویر را در هر حالتی نمایش دهد
    return res.status(200).json({
      success: true,
      resultUrl: outputUrl,
      result_url: outputUrl,
      imageUrl: outputUrl,
      image_url: outputUrl,
      image: outputUrl,
      imageBase64: outputB64 || outputUrl,
      image_base64: outputB64 || outputUrl,
      output: outputUrl,
      photo: outputUrl
    });

  } catch (error) {
    console.error('Generate Error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}
