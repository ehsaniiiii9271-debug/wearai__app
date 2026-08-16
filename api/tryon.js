module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Only POST allowed' });

  try {
    const { userPhotoBase64, clothingPhotosBase64 } = req.body || {};

    if (!userPhotoBase64 || !clothingPhotosBase64 || clothingPhotosBase64.length === 0) {
      return res.status(400).json({ success: false, error: 'تصاویر ارسال نشدند.' });
    }

    const REPLICATE_KEY = process.env.REPLICATE_API_KEY;
    if (!REPLICATE_KEY) {
      return res.status(500).json({ success: false, error: 'REPLICATE_API_KEY is missing' });
    }

    const cleanBase64 = (s) => (s.includes('base64,') ? s.split('base64,')[1] : s);
    const humanB64 = cleanBase64(userPhotoBase64);
    const clothB64 = cleanBase64(clothingPhotosBase64[0]);

    console.log('Initiating IDM-VTON prediction...');

    const response = await fetch('https://api.replicate.com/v1/predictions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${REPLICATE_KEY.trim()}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        version: 'c871bb9b046607b680486fabb55cfdee6e8d5a6d69f1814ffa850197d010dfdd',
        input: {
          human_img: `data:image/jpeg;base64,${humanB64}`,
          garm_img: `data:image/jpeg;base64,${clothB64}`,
          garment_des: 'clothing item',
          category: 'upper_body'
        }
      })
    });

    const repJson = await response.json();
    if (!response.ok) {
      return res.status(500).json({ success: false, error: repJson.detail || 'Replicate error' });
    }

    let outputUrl = null;
    if (repJson.status === 'succeeded' && repJson.output) {
      outputUrl = Array.isArray(repJson.output) ? repJson.output[0] : repJson.output;
    } else if (repJson.urls?.get) {
      for (let i = 0; i < 25; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const check = await fetch(repJson.urls.get, {
          headers: { 'Authorization': `Bearer ${REPLICATE_KEY.trim()}` }
        });
        const checkJson = await check.json();
        if (checkJson.status === 'succeeded' && checkJson.output) {
          outputUrl = Array.isArray(checkJson.output) ? checkJson.output[0] : checkJson.output;
          break;
        }
        if (checkJson.status === 'failed') throw new Error(checkJson.error || 'Failed');
      }
    }

    if (!outputUrl) {
      return res.status(504).json({ success: false, error: 'Processing timeout' });
    }

    // دانلود تصویر تولید شده و تبدیل آن به Base64 برای مصرف مستقیم در برنامه اندروید
    const imgFetch = await fetch(outputUrl);
    const arrayBuffer = await imgFetch.arrayBuffer();
    const finalBase64 = Buffer.from(arrayBuffer).toString('base64');

    return res.status(200).json({
      success: true,
      imageBase64: finalBase64,
      resultUrl: outputUrl
    });

  } catch (err) {
    console.error('Handler error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};
