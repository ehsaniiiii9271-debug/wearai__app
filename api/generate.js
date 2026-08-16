export default async function handler(req, res) {
  if (req.method!== 'POST') return res.status(405).json({ error: 'Only POST' });
  try {
    const { userPhotoBase64, clothingPhotosBase64, personImage, clothingImage } = req.body || {};
    const person = personImage || userPhotoBase64;
    const cloth = clothingPhotosBase64?.[0] || clothingImage || clothingPhotosBase64;

    if (!person ||!cloth) return res.status(400).json({ success: false, error: 'images missing' });

    const FAL_KEY = process.env.FAL_KEY;
    if (!FAL_KEY) return res.status(500).json({ success: false, error: 'FAL_KEY not set' });

    // آپلود عکس ها به fal storage (چون fal URL میخواد)
    async function uploadB64(b64) {
      const blob = Buffer.from(b64, 'base64');
      const r = await fetch("https://rest.alpha.fal.ai/storage/upload", {
        method: "POST",
        headers: { "Authorization": `Key ${FAL_KEY}`, "Content-Type": "image/jpeg" },
        body: blob
      });
      const j = await r.json();
      return j.url;
    }

    const personUrl = await uploadB64(person);
    const clothUrl = await uploadB64(cloth);

    const result = await fetch("https://queue.fal.run/fal-ai/cat-vton", {
      method: "POST",
      headers: {
        "Authorization": `Key ${FAL_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        input: {
          human_image_url: personUrl,
          garment_image_url: clothUrl,
          garment_type: "upper"
        }
      })
    });

    const data = await result.json();
    if (!result.ok) return res.status(500).json({ success: false, error: JSON.stringify(data).slice(0,1000) });

    // fal queue هست، باید status رو چک کنیم
    let imageUrl = data?.response?.image?.url || data?.images?.[0]?.url;

    // اگه queue داد، 5 ثانیه صبر کن و بگیر
    if (data.request_id &&!imageUrl) {
      await new Promise(r => setTimeout(r, 5000));
      const statusRes = await fetch(`https://queue.fal.run/fal-ai/cat-vton/requests/${data.request_id}/status`, {
        headers: { "Authorization": `Key ${FAL_KEY}` }
      });
      const statusData = await statusRes.json();
      imageUrl = statusData?.response?.image?.url;
    }

    if (!imageUrl) return res.status(500).json({ success: false, error: 'No image returned from fal', raw: data });

    // دانلود عکس و تبدیل به base64 برای اپ
    const imgRes = await fetch(imageUrl);
    const buf = await imgRes.arrayBuffer();
    const base64 = Buffer.from(buf).toString('base64');

    return res.status(200).json({ success: true, imageBase64: base64 });

  } catch (e) {
    return res.status(500).json({ success: false, error: e.message });
  }
}
