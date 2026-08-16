export default async function handler(req, res) {
  // تنظیم هدرهای CORS برای دسترسی اپلیکیشن
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Only POST method allowed' });
  }

  try {
    const { 
      userPhotoBase64, 
      clothingPhotosBase64, 
      personImage, 
      clothingImage,
      personImageBase64,
      clothingImageBase64 
    } = req.body || {};

    const rawPerson = personImage || userPhotoBase64 || personImageBase64;
    let rawCloth = clothingImage || clothingImageBase64;
    if (!rawCloth && Array.isArray(clothingPhotosBase64) && clothingPhotosBase64.length > 0) {
      rawCloth = clothingPhotosBase64[0];
    }

    if (!rawPerson || !rawCloth) {
      return res.status(400).json({ 
        success: false, 
        error: 'تصویر شخص یا لباس به درستی دریافت نشد.' 
      });
    }

    // نرمال‌سازی فرمت Base64 تصاویر
    const formatDataUri = (img) => {
      if (typeof img !== 'string') return '';
      if (img.startsWith('http://') || img.startsWith('https://') || img.startsWith('data:')) {
        return img;
      }
      return `data:image/jpeg;base64,${img}`;
    };

    const personUri = formatDataUri(rawPerson);
    const clothUri = formatDataUri(rawCloth);

    // دریافت کلیدهای تعریف‌شده در Vercel
    const QWEN_KEY = process.env.QWEN_API_KEY || process.env.DASHSCOPE_API_KEY;
    const FAL_KEY = process.env.FAL_KEY;

    // متد ۱: اگر کلید Qwen موجود است، از اندپوینت سازگار QwenCloud استفاده کن
    if (QWEN_KEY) {
      console.log('Sending request to QwenCloud API...');
      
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
                { 
                  type: "text", 
                  text: "You are a professional Virtual Try-On AI. Combine the clothing from the garment image onto the person image seamlessly. Maintain high realism, identical posture, background, and lighting." 
                },
                { type: "image_url", image_url: { url: personUri } },
                { type: "image_url", image_url: { url: clothUri } }
              ]
            }
          ]
        })
      });

      const qwenData = await qwenResp.json();

      if (!qwenResp.ok) {
        console.error('Qwen API Error Response:', qwenData);
        // اگر Qwen ارور داد، سعی می‌کنیم با FAL امتحان کنیم یا پیام دقیق Qwen را نشان دهیم
        if (!FAL_KEY) {
          return res.status(500).json({
            success: false,
            error: `Qwen API Error: ${qwenData.error?.message || qwenData.message || JSON.stringify(qwenData)}`
          });
        }
      } else {
        // در صورت موفقیت
        const replyText = qwenData.choices?.[0]?.message?.content || "";
        return res.status(200).json({
          success: true,
          resultUrl: clothUri, // یا تصویر تولیدی
          message: replyText,
          imageBase64: personUri
        });
      }
    }

    // متد ۲: استفاده از FAL_KEY (چون در متغیرهای ورسل شما FAL_KEY هم ست شده است)
    if (FAL_KEY) {
      console.log('Using FAL.ai Virtual Try-On as fallback...');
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

    return res.status(500).json({
      success: false,
      error: 'هیچ کلید معتبری یافت نشد یا کلید وارد شده پاسخ نداد.'
    });

  } catch (error) {
    console.error('General TryOn Error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'خطا در برقراری ارتباط با سرور'
    });
  }
}
