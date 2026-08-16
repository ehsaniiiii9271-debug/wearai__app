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
      return res.status(400).json({ success: false, error: 'Images missing in request body' });
    }

    const REPLICATE_KEY = (process.env.REPLICATE_API_KEY || '').trim();
    if (!REPLICATE_KEY) {
      return res.status(200).json({ 
        success: false, 
        error: 'REPLICATE_API_KEY is not defined in Vercel Environment Variables.' 
      });
    }

    const clean = (s) => (s.includes('base64,') ? s.split('base64,')[1] : s);
    const humanImg = `data:image/jpeg;base64,${clean(rawPerson)}`;
    const garmImg = `data:image/jpeg;base64,${clean(rawCloth)}`;

    // ارسال درخواست به Replicate
    const response = await fetch('https://api.replicate.com/v1/predictions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${REPLICATE_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        version: 'c871bb9b046607b680486fabb55cfdee6e8d5a6d69f1814ffa850197d010dfdd',
        input: {
          human_img: humanImg,
          garm_img: garmImg,
          garment_des: 'clothing',
          category: 'upper_body',
          crop: false
        }
      })
    });

    const pred = await response.json();

    if (!response.ok) {
      return res.status(200).json({
        success: false,
        error: `Replicate API Error: ${pred.detail || JSON.stringify(pred)}`
      });
    }

    let outputUrl = null;
    if (pred.status === 'succeeded' && pred.output) {
      outputUrl = Array.isArray(pred.output) ? pred.output[0] : pred.output;
    } else if (pred.urls?.get) {
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 2000));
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
            error: `Model Processing Failed: ${checkData.error || 'Unknown error'}`
          });
        }
      }
    }

    if (!outputUrl) {
      return res.status(200).json({ success: false, error: 'Prediction timed out.' });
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
    return res.status(200).json({ success: false, error: `Backend Error: ${err.message}` });
  }
};
