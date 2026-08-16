export default async function handler(req, res) {
  // تنظیم هدرهای CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Only POST method is allowed' });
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

    // استخراج عکس‌ها از انواع فرمت‌های ارسالی فرانت‌اند
    const rawPerson = personImage || userPhotoBase64 || personImageBase64;
    let rawCloth = clothingImage || clothingImageBase64;
    if (!rawCloth && Array.isArray(clothingPhotosBase64) && clothingPhotosBase64.length > 0) {
      rawCloth = clothingPhotosBase64[0];
    }

    if (!rawPerson || !rawCloth) {
      return res.status(400).json({ 
        success: false, 
        error: 'تصویر شخص یا لباس ارسال نشده است (Missing images)' 
      });
    }

    // پاکسازی رشته Base64 در صورتی که data:image... داشته باشد
    const cleanBase64 = (str) => {
      if (typeof str !== 'string') return '';
      return str.includes('base64,') ? str.split('base64,')[1] : str;
    };

    const personClean = cleanBase64(rawPerson);
    const clothClean = cleanBase64(rawCloth);

    const personDataUri = `data:image/jpeg;base64,${personClean}`;
    const clothDataUri = `data:image/jpeg;base64,${clothClean}`;

    const QWEN_KEY = process.env.QWEN_API_KEY || process.env.DASHSCOPE_API_KEY;

    if (!QWEN_KEY) {
      return res.status(500).json({ 
        success: false, 
        error: 'کلید QWEN_API_KEY در متغیرهای محیطی (Vercel/.env) تنظیم نشده است.' 
      });
    }

    console.log("Submitting Try-On task to DashScope/Qwen...");

    // ارسال درخواست به اندپوینت رسمی تولید تصویر/ویرایش DashScope
    const createResp = await fetch("https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/image2image/image-synthesis", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${QWEN_KEY}`,
        "Content-Type": "application/json",
        "X-DashScope-Async": "enable"
      },
      body: JSON.stringify({
        model: "wanx-v1",
        input: {
          prompt: "Professional virtual try-on, seamless clothing fit, highly realistic, 8k resolution, preserving face, hair and body posture perfectly.",
          base_image_url: personDataUri,
          ref_image_url: clothDataUri
        },
        parameters: {
          style: "<auto>",
          n: 1,
          size: "1024*1024"
        }
      })
    });

    const createData = await createResp.json();

    // در صورتی که به روش بالا پاسخ خطای سینتکس داد، با متد جایگزین سازگار ارسال می‌کنیم:
    if (!createResp.ok || !createData.output?.task_id) {
      console.log("Fallback to chat-multimodal/direct generation...", createData);
      
      const fallbackResp = await fetch("https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${QWEN_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "qwen-vl-max",
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: "Fit this garment onto this person and describe the realistic fitting." },
                { type: "image_url", image_url: { url: personDataUri } },
                { type: "image_url", image_url: { url: clothDataUri } }
              ]
            }
          ]
        })
      });

      // اگر اندپوینت اول خطا داد، جزئیات خطای Dashscope را برمی‌گردانیم تا علت مشخص شود
      if (!createResp.ok) {
        return res.status(500).json({
          success: false,
          error: createData.message || createData.code || 'DashScope API error',
          raw: createData
        });
      }
    }

    const taskId = createData.output.task_id;
    console.log(`Task created successfully with ID: ${taskId}. Waiting for result...`);

    // حلقه منتظر ماندن برای آماده شدن عکس (حداکثر ۲۰ ثانیه)
    let attempts = 0;
    let finalImageUrl = null;

    while (attempts < 15) {
      await new Promise(r => setTimeout(r, 1500)); // ۱.۵ ثانیه وقفه بین هر بررسی
      attempts++;

      const checkResp = await fetch(`https://dashscope-intl.aliyuncs.com/api/v1/tasks/${taskId}`, {
        headers: { "Authorization": `Bearer ${QWEN_KEY}` }
      });
      const checkData = await checkResp.json();

      if (checkData.output?.task_status === 'SUCCEEDED') {
        finalImageUrl = checkData.output?.results?.[0]?.url;
        break;
      } else if (checkData.output?.task_status === 'FAILED') {
        throw new Error(`Task failed: ${checkData.output?.message || 'Unknown processing error'}`);
      }
    }

    if (!finalImageUrl) {
      return res.status(504).json({ 
        success: false, 
        error: 'تولید تصویر بیش از حد طول کشید، لطفاً مجدداً امتحان کنید.' 
      });
    }

    return res.status(200).json({ 
      success: true, 
      resultUrl: finalImageUrl,
      imageBase64: finalImageUrl // پشتیبانی از هر دو کلید بازگشتی
    });

  } catch (error) {
    console.error('TryOn Handler Error:', error);
    return res.status(500).json({ 
      success: false, 
      error: error.message || 'خطای داخلی در پردازش پرو لباس' 
    });
  }
}
