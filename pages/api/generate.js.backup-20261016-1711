module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Only POST allowed' });

  try {
    const body = req.body || {};
    const rawPerson = body.userPhotoBase64 || body.personImage || body.image;
    let rawCloth = body.clothingPhotosBase64 ? body.clothingPhotosBase64[0] : (body.clothingImage || body.cloth);

    if (!rawPerson || !rawCloth) {
      return res.status(200).json({ success: false, error: 'تصاویر ارسال نشدند.' });
    }

    const REPLICATE_KEY = (process.env.REPLICATE_API_KEY || '').trim();
    if (!REPLICATE_KEY) {
      return res.status(200).json({ 
        success: false, 
        error: 'کلید REPLICATE_API_KEY در ورسل تنظیم نشده است.' 
      });
    }

    const clean = (s) => (s.includes('base64,') ? s.split('base64,')[1] : s);
    const humanImg = `data:image/jpeg;base64,${clean(rawPerson)}`;
    const garmImg = `data:image/jpeg;base64,${clean(rawCloth)}`;

    // ساخت Prediction با استفاده از مدل فعال Replicate
    const modelsToTry = [
      'https://api.replicate.com/v1/models/cuuupid/idm-vton/predictions',
      'https://api.replicate.com/v1/models/yisol/idm-vton/predictions',
      'https://api.replicate.com/v1/models/fashn-ai/fashn-tryon/predictions'
    ];

    let pred = null;
    let lastError = null;

    for (const modelUrl of modelsToTry) {
      try {
        const response = await fetch(modelUrl, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${REPLICATE_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            input: {
              human_img: humanImg,
              garm_img: garmImg,
              garment_des: 'clothing item',
              category: 'upper_body',
              crop: false,
              steps: 30
            }
          })
        });

        const data = await response.json();
        if (response.ok && data && (data.id || data.urls)) {
          pred = data;
          break;
        } else {
          lastError = data.detail || JSON.stringify(data);
        }
      } catch (err) {
        lastError = err.message;
      }
    }

    if (!pred) {
      return res.status(200).json({
        success: false,
        error: `Replicate: ${lastError || 'خطا در برقراری ارتباط با مدل Replicate'}`
      });
    }

    let outputUrl = null;
    if (pred.status === 'succeeded' && pred.output) {
      outputUrl = Array.isArray(pred.output) ? pred.output[0] : pred.output;
    } else if (pred.urls?.get) {
      for (let i = 0; i < 35; i++) {
        await new Promise((r) => setTimeout(r, 2500));
        const check = await fetch(pred.urls.get, {
          headers: { 'Authorization': `Bearer ${REPLICATE_KEY}` }
        });
        const checkData = await check.json();
        
        if (checkData.status === 'succeeded' && checkData.output) {
          outputUrl = Array.isArray(checkData.output) ? checkData.output[0] : checkData.output;
          break;
        }
        if (checkData.status === 'failed') {
          return res.status(200).json({
            success: false,
            error: `Model Failed: ${checkData.error || 'Failed'}`
          });
        }
      }
    }

    if (!outputUrl) {
      return res.status(200).json({ success: false, error: 'زمان پردازش به پایان رسید.' });
    }

    // دانلود و تبدیل عکس به Base64
    const imgFetch = await fetch(outputUrl);
    const buffer = await imgFetch.arrayBuffer();
    const resultBase64 = Buffer.from(buffer).toString('base64');

    return res.status(200).json({
      success: true,
      imageBase64: resultBase64,
      resultUrl: outputUrl
    });

  } catch (err) {
    return res.status(200).json({ success: false, error: `Backend: ${err.message}` });
  }
};
