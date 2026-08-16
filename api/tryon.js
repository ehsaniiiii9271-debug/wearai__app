module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Only POST allowed' });

  try {
    const body = req.body || {};
    
    // دریافت عکس‌ها
    const rawPerson = body.personImage || body.userPhotoBase64 || body.personImageBase64 || body.image || body.photo;
    let rawCloth = body.clothingImage || body.clothingImageBase64 || body.cloth || body.garment;
    if (!rawCloth && Array.isArray(body.clothingPhotosBase64) && body.clothingPhotosBase64.length > 0) {
      rawCloth = body.clothingPhotosBase64[0];
    }

    if (!rawPerson || !rawCloth) {
      return res.status(400).json({ success: false, error: 'عکس‌ها ارسال نشدند.' });
    }

    const REPLICATE_KEY = process.env.REPLICATE_API_KEY;
    if (!REPLICATE_KEY) {
      return res.status(500).json({ success: false, error: 'کلید REPLICATE_API_KEY در ورسل تنظیم نشده است.' });
    }

    const formatData = (d) => (d.startsWith('http') || d.startsWith('data:') ? d : `data:image/jpeg;base64,${d}`);
    const humanImg = formatData(rawPerson);
    const garmImg = formatData(rawCloth);

    console.log('Calling Replicate API...');

    const response = await fetch('https://api.replicate.com/v1/predictions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${REPLICATE_KEY.trim()}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        version: 'c871bb9b046607b680486fabb55cfdee6e8d5a6d69f1814ffa850197d010dfdd',
        input: {
          human_img: humanImg,
          garm_img: garmImg,
          garment_des: 'clothing',
          category: 'upper_body'
        }
      })
    });

    const resJson = await response.json();

    if (!response.ok) {
      return res.status(500).json({
        success: false,
        error: `Replicate Error: ${resJson.detail || resJson.error || JSON.stringify(resJson)}`
      });
    }

    let finalUrl = null;
    if (resJson.status === 'succeeded' && resJson.output) {
      finalUrl = Array.isArray(resJson.output) ? resJson.output[0] : resJson.output;
    } else if (resJson.urls?.get) {
      // انتظار برای ساخت عکس
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 2500));
        const check = await fetch(resJson.urls.get, {
          headers: { 'Authorization': `Bearer ${REPLICATE_KEY.trim()}` }
        });
        const checkJson = await check.json();
        if (checkJson.status === 'succeeded' && checkJson.output) {
          finalUrl = Array.isArray(checkJson.output) ? checkJson.output[0] : checkJson.output;
          break;
        }
        if (checkJson.status === 'failed') {
          throw new Error(`Model Error: ${checkJson.error || 'Failed'}`);
        }
      }
    }

    if (!finalUrl) {
      return res.status(504).json({ success: false, error: 'زمان پردازش به پایان رسید.' });
    }

    return res.status(200).json({
      success: true,
      resultUrl: finalUrl,
      imageUrl: finalUrl,
      image: finalUrl,
      imageBase64: finalUrl,
      output: finalUrl
    });

  } catch (err) {
    console.error('Crash error:', err);
    return res.status(500).json({ success: false, error: `Crash: ${err.message}` });
  }
};
