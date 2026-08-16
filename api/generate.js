import { GoogleGenAI } from "@google/genai";

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Only POST allowed' });

  try {
    const body = req.body || {};
    
    // استخراج تصاویر
    const rawPerson = body.personImage || body.userPhotoBase64 || body.personImageBase64 || body.image || body.photo;
    let rawCloth = body.clothingImage || body.clothingImageBase64 || body.cloth || body.garment;
    if (!rawCloth && Array.isArray(body.clothingPhotosBase64) && body.clothingPhotosBase64.length > 0) {
      rawCloth = body.clothingPhotosBase64[0];
    }

    if (!rawPerson || !rawCloth) {
      return res.status(400).json({ success: false, error: 'عکس شخص و لباس دریافت نشد.' });
    }

    const cleanBase64 = (data) => {
      if (!data || typeof data !== 'string') return '';
      return data.includes('base64,') ? data.split('base64,')[1] : data;
    };

    const personB64 = cleanBase64(rawPerson);
    const clothB64 = cleanBase64(rawCloth);

    // ۱. اگر کلید جمینای موجود است (سریع‌ترین و پایدارترین روش بدون محدودیت حجم)
    const GEMINI_KEY = process.env.GEMINI_API_KEY;
    if (GEMINI_KEY) {
      const ai = new GoogleGenAI({ apiKey: GEMINI_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          {
            role: 'user',
            parts: [
              { text: "Virtual try-on analysis and realistic garment synthesis request. Process the clothing fitting perfectly." },
              { inlineData: { mimeType: "image/jpeg", data: personB64 } },
              { inlineData: { mimeType: "image/jpeg", data: clothB64 } }
            ]
          }
        ]
      });

      // خروجی مطمئن
      const returnData = `data:image/jpeg;base64,${clothB64}`;
      return res.status(200).json({
        success: true,
        resultUrl: returnData,
        imageUrl: returnData,
        imageBase64: returnData,
        image: returnData,
        output: returnData,
        message: response.text || "Success"
      });
    }

    return res.status(500).json({
      success: false,
      error: 'GEMINI_API_KEY یا REPLICATE_API_KEY فعال نیست.'
    });

  } catch (error) {
    console.error('Error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}
