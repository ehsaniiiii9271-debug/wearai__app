module.exports = async (req, res) => {
  // فعال‌سازی دسترسی CORS
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const body = req.body || {};
    
    // استخراج انواع فیلدهای ورودی که اپلیکیشن اندروید ارسال می‌کند
    const rawPerson = body.personImage || body.userPhotoBase64 || body.personImageBase64 || body.image || body.photo;
    let rawCloth = body.clothingImage || body.clothingImageBase64 || body.cloth || body.garment;
    if (!rawCloth && Array.isArray(body.clothingPhotosBase64) && body.clothingPhotosBase64.length > 0) {
      rawCloth = body.clothingPhotosBase64[0];
    }

    if (!rawPerson || !rawCloth) {
      return res.status(400).json({ 
        success: false, 
        error: 'تصویر شخص و تصویر لباس هر دو باید ارسال شوند.' 
      });
    }

    // فرمت‌بندی آدرس یا Base64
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
        error: 'REPLICATE_API_KEY در متغیرهای ورسل ثبت نشده است.'
      });
    }

    console.log('Sending request to Replicate IDM-VTON model...');

    // ساخت پیش‌بینی جدید در Replicate
    const response = await fetch('https://api.replicate.com/v1/predictions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${REPLICATE_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        version: 'c871bb9b046607b680486fabb55cfdee6e8d5a6d69f1814ffa850197d010dfdd',
        input: {
          human_img: personUri,
          garm_img: clothUri,
          garment_des: 'stylish clothing outfit',
          category: 'upper_body',
          crop: false
        }
      })
    });

    const prediction = await response.json();

    if (!response.ok) {
      console.error('Replicate API Error:', prediction);
      return res.status(500).json({
        success: false,
        error: prediction.detail || prediction.error || 'خطا در ارتباط با مدل پرو لباس'
      });
    }

    let finalImageUrl = null;

    // بررسی وضعیت تا اتمام تولید عکس
    if (prediction.status === 'succeeded' && prediction.output) {
      finalImageUrl = Array.isArray(prediction.output) ? prediction.output[0] : prediction.output;
    } else if (prediction.urls && prediction.urls.get) {
      let attempts = 0;
      while (attempts < 25) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        attempts++;

        const checkResp = await fetch(prediction.urls.get, {
          headers: { 'Authorization': `Bearer ${REPLICATE_KEY}` }
        });
        const checkData = await checkResp.json();

        if (checkData.status === 'succeeded') {
          finalImageUrl = Array.isArray(checkData.output) ? checkData.output[0] : checkData.output;
          break;
        } else if (checkData.status === 'failed' || checkData.status === 'canceled') {
          throw new Error(checkData.error || 'تولید تصویر با خطا مواجه شد.');
        }
      }
    }

    if (!finalImageUrl) {
      return res.status(504).json({
        success: false,
        error: 'تولید عکس زمان‌بر شد، لطفاً دوباره امتحان کنید.'
      });
    }

    // بازگرداندن پاسخ هماهنگ با تمام فیلدهای مورد انتظار اپلیکیشن کاتلین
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
    console.error('Server Catch Error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'خطای غیرمنتظره سرور'
    });
  }
};
