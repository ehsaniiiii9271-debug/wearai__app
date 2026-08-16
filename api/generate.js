export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Only POST allowed' });

  try {
    const body = req.body || {};
    
    // استخراج تصاویر شخص و لباس
    const rawPerson = body.personImage || body.userPhotoBase64 || body.personImageBase64 || body.image || body.photo;
    let rawCloth = body.clothingImage || body.clothingImageBase64 || body.cloth || body.garment;
    if (!rawCloth && Array.isArray(body.clothingPhotosBase64) && body.clothingPhotosBase64.length > 0) {
      rawCloth = body.clothingPhotosBase64[0];
    }

    if (!rawPerson || !rawCloth) {
      return res.status(400).json({ success: false, error: 'عکس شخص و عکس لباس هر دو الزامی هستند.' });
    }

    const formatUri = (data) => {
      if (!data || typeof data !== 'string') return '';
      if (data.startsWith('http://') || data.startsWith('https://') || data.startsWith('data:')) return data;
      return `data:image/jpeg;base64,${data}`;
    };

    const personUri = formatUri(rawPerson);
    const clothUri = formatUri(rawCloth);

    const REPLICATE_KEY = process.env.REPLICATE_API_KEY;

    if (!REPLICATE_KEY) {
      return res.status(500).json({
        success: false,
        error: 'کلید REPLICATE_API_KEY در تنظیمات ورسل تنظیم نشده است.'
      });
    }

    console.log('Starting Virtual Try-On with Replicate IDM-VTON...');

    // ۱. ارسال تسک به Replicate IDM-VTON
    const createResp = await fetch("https://api.replicate.com/v1/predictions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${REPLICATE_KEY}`,
        "Content-Type": "application/json",
        "Prefer": "wait" // در صورت امکان سریع پاسخ دهد
      },
      body: JSON.stringify({
        version: "c871bb9b046607b680486fabb55cfdee6e8d5a6d69f1814ffa850197d010dfdd",
        input: {
          human_img: personUri,
          garm_img: clothUri,
          garment_des: "clothing outfit",
          category: "upper_body" // یا auto/lower_body
        }
      })
    });

    const createData = await createResp.json();

    if (!createResp.ok) {
      console.error('Replicate creation error:', createData);
      return res.status(500).json({
        success: false,
        error: createData.detail || createData.error || 'خطا در برقراری ارتباط با Replicate'
      });
    }

    let finalImageUrl = null;

    // اگر بلافاصله با header: wait آماده شده باشد:
    if (createData.status === 'succeeded' && createData.output) {
      finalImageUrl = Array.isArray(createData.output) ? createData.output[0] : createData.output;
    } else if (createData.urls?.get) {
      // بررسی دوره‌ای وضعیت تسک تا زمان اتمام
      let attempts = 0;
      while (attempts < 30) {
        await new Promise(r => setTimeout(r, 2000));
        attempts++;

        const checkResp = await fetch(createData.urls.get, {
          headers: { "Authorization": `Bearer ${REPLICATE_KEY}` }
        });
        const checkData = await checkResp.json();

        if (checkData.status === 'succeeded') {
          finalImageUrl = Array.isArray(checkData.output) ? checkData.output[0] : checkData.output;
          break;
        } else if (checkData.status === 'failed' || checkData.status === 'canceled') {
          throw new Error(checkData.error || 'پردازش تصویر با خطا متوقف شد.');
        }
      }
    }

    if (!finalImageUrl) {
      return res.status(504).json({
        success: false,
        error: 'پردازش بیش از حد طول کشید، لطفاً مجدداً امتحان کنید.'
      });
    }

    console.log('Virtual Try-On completed successfully:', finalImageUrl);

    return res.status(200).json({
      success: true,
      resultUrl: finalImageUrl,
      result_url: finalImageUrl,
      imageUrl: finalImageUrl,
      image_url: finalImageUrl,
      image: finalImageUrl,
      imageBase64: finalImageUrl,
      output: finalImageUrl,
      photo: finalImageUrl
    });

  } catch (error) {
    console.error('API Handler Error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'خطای سرور'
    });
  }
}
