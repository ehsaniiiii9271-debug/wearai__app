export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Only POST allowed' });

  try {
    const body = req.body || {};
    
    // استخراج تصاویر مدل و لباس
    const rawPerson = body.personImage || body.userPhotoBase64 || body.personImageBase64 || body.image || body.photo;
    let rawCloth = body.clothingImage || body.clothingImageBase64 || body.cloth || body.garment;
    if (!rawCloth && Array.isArray(body.clothingPhotosBase64) && body.clothingPhotosBase64.length > 0) {
      rawCloth = body.clothingPhotosBase64[0];
    }

    if (!rawPerson || !rawCloth) {
      return res.status(400).json({ success: false, error: 'تصویر شخص و لباس هر دو الزامی هستند.' });
    }

    const formatUri = (data) => {
      if (!data || typeof data !== 'string') return '';
      if (data.startsWith('http') || data.startsWith('data:')) return data;
      return `data:image/jpeg;base64,${data}`;
    };

    const personUri = formatUri(rawPerson);
    const clothUri = formatUri(rawCloth);

    const FAL_KEY = process.env.FAL_KEY;
    const REPLICATE_KEY = process.env.REPLICATE_API_KEY;

    let finalImageUrl = null;

    // ۱. استفاده از FAL.ai (سریع‌ترین موتور پرو لباس)
    if (FAL_KEY) {
      console.log('Generating realistic Virtual Try-On via FAL.ai...');
      try {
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
        
        // بررسی صف تا زمان تولید کامل عکس
        if (falData.request_id) {
          let statusAttempts = 0;
          while (statusAttempts < 20) {
            await new Promise(r => setTimeout(r, 2000));
            statusAttempts++;
            
            const checkResp = await fetch(`https://queue.fal.run/fal-ai/kling/requests/${falData.request_id}`, {
              headers: { "Authorization": `Key ${FAL_KEY}` }
            });
            const checkData = await checkResp.json();
            if (checkData.image?.url) {
              finalImageUrl = checkData.image.url;
              break;
            }
          }
        } else if (falData.image?.url) {
          finalImageUrl = falData.image.url;
        }
      } catch (e) {
        console.warn('FAL error:', e.message);
      }
    }

    // ۲. استفاده از Replicate IDM-VTON در صورت وجود کلید
    if (!finalImageUrl && REPLICATE_KEY) {
      console.log('Generating via Replicate IDM-VTON...');
      try {
        const repResp = await fetch("https://api.replicate.com/v1/predictions", {
          method: "POST",
          headers: {
            "Authorization": `Token ${REPLICATE_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            version: "c871bb9b046607b680486fabb55cfdee6e8d5a6d69f1814ffa850197d010dfdd",
            input: {
              human_img: personUri,
              garm_img: clothUri,
              garment_des: "clothing item",
              category: "lower_body" // مناسب برای شلوارک/دامن یا upper_body
            }
          })
        });

        const repData = await repResp.json();
        if (repData.urls?.get) {
          let repAttempts = 0;
          while (repAttempts < 20) {
            await new Promise(r => setTimeout(r, 2000));
            repAttempts++;
            const check = await fetch(repData.urls.get, {
              headers: { "Authorization": `Token ${REPLICATE_KEY}` }
            });
            const checkData = await check.json();
            if (checkData.status === 'succeeded') {
              finalImageUrl = Array.isArray(checkData.output) ? checkData.output[0] : checkData.output;
              break;
            }
          }
        }
      } catch (e) {
        console.warn('Replicate error:', e.message);
      }
    }

    if (!finalImageUrl) {
      return res.status(500).json({
        success: false,
        error: 'مدل هوش مصنوعی نتوانست عکس جدید تولید کند. لطفاً مطمئن شوید حساب FAL_KEY یا REPLICATE_API_KEY شما دارای اعتبار است.'
      });
    }

    return res.status(200).json({
      success: true,
      resultUrl: finalImageUrl,
      imageUrl: finalImageUrl,
      image: finalImageUrl,
      imageBase64: finalImageUrl
    });

  } catch (error) {
    console.error('Final Generate Error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}
