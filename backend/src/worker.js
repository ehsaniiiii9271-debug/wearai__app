// ============================================================================
// SINGLE WORKER.JS (ZERO EXTERNAL DEPENDENCIES)
// ============================================================================

const PLANS = {
  'weekly': { price: 5.00, days: 7, type: 'premium' },
  'monthly': { price: 7.99, days: 30, type: 'premium' },
  'business_starter': { price: 20, codes: 50, type: 'business' },
  'business_growth': { price: 40, codes: 150, type: 'business' },
  'business_pro': { price: 70, codes: 400, type: 'business' },
  'business_enterprise': { price: 120, codes: 1000, type: 'business' }
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
  });
}

function makeWearCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const suffix = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `WEAR-${suffix}`;
}

function makeDownloadToken() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `wear-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

async function getSellerDocumentByPublicKey(publicKey, env) {
  if (!publicKey || !env.FIREBASE_PROJECT_ID) return null;

  try {
    const token = await getFirestoreToken(env);
    const query = {
      structuredQuery: {
        from: [{ collectionId: 'sellers' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'public_key' },
            op: 'EQUAL',
            value: { stringValue: publicKey }
          }
        }
      }
    };

    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents:runQuery`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(query)
    });

    if (!res.ok) return null;
    const results = await res.json();
    const doc = Array.isArray(results) ? results.find(r => r.document)?.document : null;
    if (!doc) return null;
    return doc.fields || {};
  } catch (error) {
    console.error('Seller lookup failed:', error.message);
    return null;
  }
}

async function reserveSellerCode(publicKey, env) {
  const sellerDoc = await getSellerDocumentByPublicKey(publicKey, env);
  if (!sellerDoc) throw new Error('Seller not found');

  const sellerName = getFirestoreValue(sellerDoc.name) || getFirestoreValue(sellerDoc.displayName) || getFirestoreValue(sellerDoc.email) || 'Seller';
  const code = makeWearCode();
  const token = makeDownloadToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();

  const tokenFields = {
    token: { stringValue: token },
    code: { stringValue: code },
    seller_pk: { stringValue: publicKey },
    seller_name: { stringValue: sellerName },
    status: { stringValue: 'pending' },
    created_at: { timestampValue: now.toISOString() },
    expires_at: { timestampValue: expiresAt }
  };

  await setFirestoreDocument('seller_download_tokens', token, tokenFields, env);

  return {
    success: true,
    code,
    token,
    sellerName,
    sellerPk: publicKey,
    expiresAt
  };
}

async function redeemReservedCodeByToken(token, userId, env) {
  if (!token) throw new Error('Missing token');
  const firestoreToken = await getFirestoreToken(env);
  const docUrl = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/seller_download_tokens/${token}`;
  const docRes = await fetch(docUrl, { headers: { Authorization: `Bearer ${firestoreToken}` } });
  if (!docRes.ok) throw new Error('Token not found');

  const doc = await docRes.json();
  const fields = doc.fields || {};
  const status = getFirestoreValue(fields.status);
  const code = getFirestoreValue(fields.code);
  const sellerPk = getFirestoreValue(fields.seller_pk);
  if (status === 'used') throw new Error('Code already redeemed');

  const sellerDoc = await getSellerDocumentByPublicKey(sellerPk, env);
  const sellerName = getFirestoreValue(fields.seller_name) || getFirestoreValue(sellerDoc?.name) || 'Seller';
  const sellerId = getFirestoreValue(sellerDoc?.uid) || sellerPk;

  await updateFirestoreDocument('seller_download_tokens', token, {
    status: { stringValue: 'used' },
    used_by: { stringValue: userId || 'guest' },
    used_at: { timestampValue: new Date().toISOString() }
  }, env);

  const sellerRef = `sellers/${sellerId}`;
  const sellerPayload = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${sellerRef}`, {
    headers: { Authorization: `Bearer ${firestoreToken}` }
  });
  const sellerData = sellerPayload.ok ? await sellerPayload.json() : null;
  const credits = sellerData && sellerData.fields ? Number(getFirestoreValue(sellerData.fields.credits) || 0) : 0;

  if (sellerId && sellerId !== 'guest') {
    await updateFirestoreDocument('sellers', sellerId, {
      credits: { integerValue: String(Math.max(0, credits - 1)) }
    }, env);
  }

  return {
    success: true,
    code,
    sellerName,
    sellerPk,
    userId: userId || 'guest'
  };
}

async function handleSellerDownloadPage(request, env) {
  const url = new URL(request.url);
  const publicKey = decodeURIComponent((url.pathname.split('/download/seller/')[1] || '').split('/')[0] || '').trim();
  if (!publicKey) return new Response('Seller not found', { status: 400 });

  const tokenPayload = await reserveSellerCode(publicKey, env).catch(() => null);
  const code = tokenPayload?.code || 'WEAR-0000';
  const token = tokenPayload?.token || 'pending';
  const sellerName = tokenPayload?.sellerName || 'Seller';

  const pageUrl = `${url.origin}/download?token=${encodeURIComponent(token)}&code=${encodeURIComponent(code)}`;
  const downloadLink = `${url.origin}/api/download-apk?pk=${encodeURIComponent(publicKey)}&token=${encodeURIComponent(token)}&ref=${encodeURIComponent(code)}`;

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Download WearAI APK</title>
    <style>
      body { margin: 0; font-family: Inter, Arial, sans-serif; background: #0d0d0f; color: #f5e6b3; }
      .wrap { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
      .card { max-width: 720px; width: 100%; background: linear-gradient(135deg, rgba(49,36,17,.95), rgba(14,13,18,.96)); border: 1px solid rgba(245,227,176,.35); border-radius: 24px; padding: 32px; box-shadow: 0 20px 60px rgba(0,0,0,.45); }
      h1 { font-size: clamp(2rem, 4vw, 3rem); margin: 0 0 14px; color: #f7d976; }
      p { line-height: 1.7; color: #f3e6c7; }
      .meta { display: flex; gap: 12px; flex-wrap: wrap; margin: 20px 0 28px; }
      .pill { background: rgba(255,208,92,.1); border: 1px solid rgba(255,208,92,.35); border-radius: 999px; padding: 8px 14px; font-size: 13px; }
      .cta { display: inline-block; background: linear-gradient(135deg, #f0c75e, #d9a63d); color: #1b1206; font-weight: 900; text-decoration: none; border-radius: 14px; padding: 16px 26px; letter-spacing: .04em; }
      .cta:hover { filter: brightness(1.05); }
      .small { font-size: 12px; opacity: .8; }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="card">
        <h1>Download WearAI APK</h1>
        <p>Hello ${sellerName}! Your seller code is ready and will be applied after install.</p>
        <div class="meta">
          <span class="pill">Seller ID: ${publicKey}</span>
          <span class="pill">Code: ${code}</span>
        </div>
        <a class="cta" href="${downloadLink}">Download WearAI APK</a>
        <p class="small">Saved for this device: ${code} and token ${token}</p>
      </div>
    </div>
    <script>
      try {
        const code = '${code}';
        const token = '${token}';
        localStorage.setItem('wearai_pending_code', code);
        localStorage.setItem('wearai_pending_token', token);
        const nextUrl = '/download?token=' + encodeURIComponent(token) + '&code=' + encodeURIComponent(code);
        if (window.location.pathname !== '/download') {
          history.replaceState({}, '', nextUrl);
        }
      } catch (e) {}
    </script>
  </body>
</html>`;

  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

// ----------------------------------------------------------------------------
// Base64Url Utils
// ----------------------------------------------------------------------------
function base64urlEncode(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function base64urlDecode(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// ----------------------------------------------------------------------------
// Firebase Auth JWT Verification
// ----------------------------------------------------------------------------
async function verifyAuth(request, env) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const allHeaders = Object.fromEntries(request.headers.entries());
    throw new Error('Unauthorized: Missing or invalid Authorization header. Received headers: ' + JSON.stringify(allHeaders));
  }
  const token = authHeader.split('Bearer ')[1];
  
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Unauthorized: Invalid token format');
  
  const header = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[0])));
  const payload = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[1])));
  
  const jwksRes = await fetch('https://www.googleapis.com/robot/v1/metadata/jwk/securetoken@system.gserviceaccount.com');
  const jwks = await jwksRes.json();
  const jwk = jwks.keys.find(k => k.kid === header.kid);
  if (!jwk) throw new Error('Unauthorized: Key not found');
  
  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );
  
  const isValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    base64urlDecode(parts[2]),
    new TextEncoder().encode(parts[0] + '.' + parts[1])
  );
  
  if (!isValid) throw new Error('Unauthorized: Invalid signature');
  if (payload.exp < Date.now() / 1000) throw new Error('Unauthorized: Token expired');
  if (payload.aud !== env.FIREBASE_PROJECT_ID) throw new Error('Unauthorized: Invalid audience');
  
  return payload.user_id;
}

// ----------------------------------------------------------------------------
// Google Service Account OAuth for Firestore
// ----------------------------------------------------------------------------
async function getFirestoreToken(env) {
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  
  const header = { alg: 'RS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now
  };
  
  const encodedHeader = base64urlEncode(new TextEncoder().encode(JSON.stringify(header)));
  const encodedPayload = base64urlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const unsignedToken = `${encodedHeader}.${encodedPayload}`;
  
  const pemHeader = "-----BEGIN PRIVATE KEY-----";
  const pemFooter = "-----END PRIVATE KEY-----";
  const pemContents = sa.private_key.substring(pemHeader.length, sa.private_key.length - pemFooter.length).replace(/\s/g, '');
  const binaryDer = Uint8Array.from(atob(pemContents), c => c.charCodeAt(0));
  
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    binaryDer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(unsignedToken)
  );
  
  const jwt = `${unsignedToken}.${base64urlEncode(signature)}`;
  
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`
  });
  
  const data = await res.json();
  if (!data.access_token) throw new Error('Failed to get Firestore token');
  return data.access_token;
}

// ----------------------------------------------------------------------------
// Firestore Helpers
// ----------------------------------------------------------------------------
async function setFirestoreDocument(collection, docId, fields, env) {
  const token = await getFirestoreToken(env);
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${collection}/${docId}`;
  
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
  if (!res.ok) throw new Error(`Firestore SET error: ${await res.text()}`);
  return res.json();
}

async function updateFirestoreDocument(collection, docId, fields, env) {
  const token = await getFirestoreToken(env);
  const updateMask = Object.keys(fields).map(k => `updateMask.fieldPaths=${k}`).join('&');
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${collection}/${docId}?${updateMask}`;
  
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
  if (!res.ok) throw new Error(`Firestore UPDATE error: ${await res.text()}`);
  return res.json();
}

function getFirestoreValue(field) {
  if (!field) return null;
  return field.stringValue !== undefined ? field.stringValue : 
         field.integerValue !== undefined ? parseInt(field.integerValue) :
         field.doubleValue !== undefined ? parseFloat(field.doubleValue) :
         field.booleanValue !== undefined ? field.booleanValue :
         field.timestampValue !== undefined ? field.timestampValue : null;
}

// ----------------------------------------------------------------------------
// Handlers
// ----------------------------------------------------------------------------

async function handleCreatePayment(request, env) {
  const userId = await verifyAuth(request, env);
  const { plan_id } = await request.json();

  const plan = PLANS[plan_id];
  if (!plan) throw new Error('Invalid plan_id');

  if (!env.NOWPAYMENTS_API_KEY || env.NOWPAYMENTS_API_KEY === 'YOUR_API_KEY_HERE') {
    throw new Error('NOWPAYMENTS_API_KEY is not configured');
  }

  const orderId = `WEARAI_${Date.now()}_${userId.slice(0, 8)}`;
  const npResponse = await fetch('https://api.nowpayments.io/v1/invoice', {
    method: 'POST',
    headers: {
      'x-api-key': env.NOWPAYMENTS_API_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      price_amount: plan.price,
      price_currency: 'usd',
      order_id: orderId,
      order_description: `WearAI ${plan_id}`,
      ipn_callback_url: env.NOWPAYMENTS_IPN_URL
    })
  });
  const invoice = await npResponse.json();
  if (!npResponse.ok || !invoice.id || !invoice.invoice_url) {
    throw new Error(`NOWPayments invoice creation failed: ${JSON.stringify(invoice)}`);
  }

  await setFirestoreDocument('payments', String(invoice.id), {
    userId: { stringValue: userId },
    planId: { stringValue: plan_id },
    invoiceId: { stringValue: String(invoice.id) },
    orderId: { stringValue: orderId },
    payment_status: { stringValue: 'waiting' },
    amount: { doubleValue: plan.price },
    created_at: { timestampValue: new Date().toISOString() }
  }, env);

  return jsonResponse({
    invoice_id: String(invoice.id),
    payment_status: 'waiting',
    amount: plan.price,
    payment_url: invoice.invoice_url,
    expiration_time: invoice.expiration_estimate_date || null
  });
}

async function handleCheckPayment(request, env) {
  const userId = await verifyAuth(request, env);
  const { invoice_id } = await request.json();

  if (!invoice_id) throw new Error('Missing invoice_id');

  const npResponse = await fetch(`https://api.nowpayments.io/v1/invoice/${encodeURIComponent(invoice_id)}`, {
    headers: { 'x-api-key': env.NOWPAYMENTS_API_KEY }
  });
  const invoice = await npResponse.json();
  if (!npResponse.ok) throw new Error(`NOWPayments status lookup failed: ${JSON.stringify(invoice)}`);

  return jsonResponse({ invoice_id, status: invoice.payment_status || invoice.invoice_status || invoice.status || 'waiting' });
}

async function handleActivateSubscription(request, env) {
  const userId = await verifyAuth(request, env);
  const { invoice_id, plan_id } = await request.json();

  const npResponse = await fetch(`https://api.nowpayments.io/v1/invoice/${encodeURIComponent(invoice_id)}`, {
    headers: { 'x-api-key': env.NOWPAYMENTS_API_KEY }
  });
  const paymentData = await npResponse.json();
  
  const paymentStatus = paymentData.payment_status || paymentData.invoice_status || paymentData.status;
  if (!['confirmed', 'finished'].includes(paymentStatus)) {
    return jsonResponse({ error: 'Payment not finished' }, 403);
  }

  const plan = PLANS[plan_id];
  if (plan.type === 'premium') {
    const expirationDate = new Date();
    expirationDate.setDate(expirationDate.getDate() + plan.days);
    
    await updateFirestoreDocument('subscriptions', userId, {
      plan: { stringValue: plan_id },
      expires_at: { timestampValue: expirationDate.toISOString() },
      status: { stringValue: 'active' }
    }, env);
  } else if (plan.type === 'business') {
    for (let i = 0; i < plan.codes; i++) {
      const code = `FITAI-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
      await setFirestoreDocument('business_codes', code, {
        store_id: { stringValue: userId },
        used: { booleanValue: false },
        created_at: { timestampValue: new Date().toISOString() }
      }, env);
    }
    await updateFirestoreDocument('stores', userId, {
      plan: { stringValue: plan_id },
      total_codes: { integerValue: plan.codes },
      status: { stringValue: 'active' }
    }, env);
  }

  return jsonResponse({ success: true, message: 'Subscription activated' });
}

async function handleRedeemBusinessCode(request, env) {
  const userId = await verifyAuth(request, env);
  const { code } = await request.json();

  const token = await getFirestoreToken(env);
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/business_codes/${code}`;
  const codeResponse = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
  
  if (!codeResponse.ok) return jsonResponse({ error: 'Code not found' }, 404);
  const codeDoc = await codeResponse.json();

  if (codeDoc.fields.used.booleanValue) {
    return jsonResponse({ error: 'Code already redeemed' }, 403);
  }

  await updateFirestoreDocument('business_codes', code, {
    used: { booleanValue: true },
    redeemed_by: { stringValue: userId },
    redeemed_at: { timestampValue: new Date().toISOString() }
  }, env);

  const expirationDate = new Date();
  expirationDate.setDate(expirationDate.getDate() + 30);
  
  await updateFirestoreDocument('subscriptions', userId, {
    plan: { stringValue: 'business_premium' },
    expires_at: { timestampValue: expirationDate.toISOString() },
    status: { stringValue: 'active' }
  }, env);

  return jsonResponse({ success: true, message: 'Code redeemed successfully' });
}

async function handleSubscriptionStatus(request, env) {
  const userId = await verifyAuth(request, env);
  
  const token = await getFirestoreToken(env);
  
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/subscriptions/${userId}`;
  const subResponse = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
  
  if (!subResponse.ok) return jsonResponse({ status: 'inactive' });
  const subDoc = await subResponse.json();

  return jsonResponse({
    status: getFirestoreValue(subDoc.fields.status) || 'inactive',
    plan: getFirestoreValue(subDoc.fields.plan),
    expires_at: getFirestoreValue(subDoc.fields.expires_at)
  });
}

async function handlePaymentHistory(request, env) {
  const userId = await verifyAuth(request, env);
  
  const token = await getFirestoreToken(env);
  
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents:runQuery`;
  const query = {
    structuredQuery: {
      from: [{ collectionId: 'payments' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'userId' },
          op: 'EQUAL',
          value: { stringValue: userId }
        }
      }
    }
  };
  
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(query)
  });
  
  const results = await response.json();
  const history = results.map(res => {
    if (!res.document) return null;
    const fields = res.document.fields;
    return {
      invoice_id: getFirestoreValue(fields.invoiceId),
      amount: getFirestoreValue(fields.amount),
      currency: getFirestoreValue(fields.currency),
      date: getFirestoreValue(fields.created_at),
      subscription: getFirestoreValue(fields.planId),
      status: getFirestoreValue(fields.payment_status)
    };
  }).filter(Boolean);
  
  return jsonResponse(history);
}

// ----------------------------------------------------------------------------
// Secure Image Generation Handler (Server-Side)
// ----------------------------------------------------------------------------
async function handleGenerateImage(request, env) {
  const userId = await verifyAuth(request, env);
  
  const { userPhotoBase64, clothingPhotosBase64 } = await request.json();
  if (!userPhotoBase64 || !clothingPhotosBase64 || clothingPhotosBase64.length === 0) {
    return jsonResponse({ success: false, error: 'Missing images' }, 400);
  }

  // 1. Get Gemini key from env.
  const geminiKey = env.GEMINI_API_KEY || "";
  if (!geminiKey) {
    return jsonResponse({ success: false, error: 'Server configuration error: Gemini API Key is missing on backend' }, 500);
  }

  // 2. Generate SDXL Prompt via Gemini
  let sdxlPrompt = "Professional fashion studio photography, realistic portrait of a person wearing stylish clothing, highly detailed, 8k.";
  try {
    const promptText = `Analyze these images. The first image is a person. The others are clothing items.
Generate a highly detailed prompt for Flux/SDXL to show this person wearing ALL these clothing items.
Describe the person's features (hair, face, skin) and the clothes (style, color, material).
Professional fashion studio photography, photorealistic, 8k.
ONLY return the final prompt text.`;

    const parts = [
      { text: promptText },
      { inlineData: { mimeType: "image/jpeg", data: userPhotoBase64 } }
    ];
    for (const cloth of clothingPhotosBase64) {
      parts.push({ inlineData: { mimeType: "image/jpeg", data: cloth } });
    }

    const geminiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: parts }]
      })
    });

    if (geminiRes.ok) {
      const geminiData = await geminiRes.json();
      const text = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        sdxlPrompt = text.replace(/\n/g, " ").trim();
      }
    } else {
      console.error("Gemini API error status:", geminiRes.status, await geminiRes.text());
    }
  } catch (err) {
    console.error("Error calling Gemini on server:", err);
  }

  // 3. Call Hugging Face tryon
  const garmentBase64 = clothingPhotosBase64[0];
  let resultUrl = null;

  try {
    const garmImgObj = {
      background: `data:image/jpeg;base64,${userPhotoBase64}`,
      layers: [],
      composite: null
    };

    const dataArray = [
      garmImgObj,
      `data:image/jpeg;base64,${garmentBase64}`,
      sdxlPrompt,
      true, // is_checked
      true, // is_checked_crop
      20,   // denoise steps
      1234  // seed
    ];

    const predictRes = await fetch("https://yisol-idm-vton.hf.space/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        data: dataArray,
        fn_index: 0
      })
    });

    if (predictRes.status === 503) {
      return jsonResponse({ success: false, error: "503 Warming up model on Hugging Face" }, 503);
    }

    if (predictRes.ok) {
      const respJson = await predictRes.json();
      if (respJson.data && respJson.data.length > 0 && respJson.data[0]) {
        resultUrl = respJson.data[0].url;
      }
    } else {
      const errText = await predictRes.text();
      console.error("HF Predict error:", errText);
      throw new Error("HF Predict failed: " + errText);
    }
  } catch (e) {
    console.error("Predict failed, trying polling call...", e);
    try {
      const garmImgObj = {
        background: `data:image/jpeg;base64,${userPhotoBase64}`,
        layers: [],
        composite: null
      };

      const dataArray = [
        garmImgObj,
        `data:image/jpeg;base64,${garmentBase64}`,
        sdxlPrompt,
        true,
        true,
        20,
        1234
      ];

      const callRes = await fetch("https://yisol-idm-vton.hf.space/call/tryon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: dataArray })
      });

      if (callRes.status === 503) {
        return jsonResponse({ success: false, error: "503 Warming up model on Hugging Face" }, 503);
      }

      if (callRes.ok) {
        const respJson = await callRes.json();
        const eventId = respJson.event_id;
        if (eventId) {
          for (let attempt = 0; attempt < 10; attempt++) {
            await new Promise(resolve => setTimeout(resolve, 2000));
            const statusRes = await fetch(`https://yisol-idm-vton.hf.space/call/tryon/status/${eventId}`);
            if (statusRes.ok) {
              const text = await statusRes.text();
              const lines = text.split('\n');
              for (const line of lines) {
                if (line.includes('"url"') && line.includes('http')) {
                  const match = /"url"\s*:\s*"([^"]+)"/.exec(line);
                  if (match) {
                    resultUrl = match[1];
                    break;
                  }
                }
              }
              if (resultUrl) break;
            }
          }
        }
      }
    } catch (err2) {
      console.error("Fallback polling call failed:", err2);
    }
  }

  if (!resultUrl) {
    return jsonResponse({ success: false, error: "Failed to generate try-on image. Hugging Face Space did not return a valid URL." }, 500);
  }

  if (resultUrl.startsWith("/")) {
    resultUrl = `https://yisol-idm-vton.hf.space${resultUrl}`;
  }

  // 4. Download generated image and return as base64
  try {
    const imgRes = await fetch(resultUrl);
    if (!imgRes.ok) {
      return jsonResponse({ success: false, error: "Failed to download generated image from Hugging Face" }, 500);
    }
    const imgBuffer = await imgRes.arrayBuffer();
    
    // safe base64 conversion
    let binary = '';
    const bytes = new Uint8Array(imgBuffer);
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64Image = btoa(binary);

    return jsonResponse({
      success: true,
      imageBase64: base64Image
    });
  } catch (err) {
    console.error("Failed to process generated image:", err);
    return jsonResponse({ success: false, error: "Failed to process generated image: " + err.message }, 500);
  }
}

// ----------------------------------------------------------------------------
// Main Export
// ----------------------------------------------------------------------------
export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
      });
    }

    const url = new URL(request.url);
    const method = request.method;
    const path = url.pathname;

    try {
      if (method === 'GET' && path === '/') return jsonResponse({ status: 'ok' });
      if (method === 'GET' && path.startsWith('/download/seller/')) return await handleSellerDownloadPage(request, env);
      if (method === 'GET' && path === '/download') {
        const code = url.searchParams.get('code') || '';
        const token = url.searchParams.get('token') || '';
        const html = `<!doctype html><html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>WearAI APK</title><style>body{margin:0;background:#0d0d0f;color:#f7d976;font-family:Arial,sans-serif;display:grid;place-items:center;min-height:100vh} .box{max-width:600px;padding:32px;border:1px solid rgba(247,217,118,.4);border-radius:22px;background:rgba(25,18,10,.95)} a{display:inline-block;margin-top:16px;background:linear-gradient(135deg,#f0c75e,#d9a63d);color:#1a140a;padding:14px 22px;border-radius:12px;text-decoration:none;font-weight:900}</style></head><body><div class="box"><h1>Download WearAI APK</h1><p>Code: ${code || 'WEAR-0000'}</p><p>Token: ${token || 'pending'}</p><a href="/api/download-apk?pk=${encodeURIComponent(url.searchParams.get('pk') || '')}&token=${encodeURIComponent(token)}&ref=${encodeURIComponent(code)}">Download WearAI APK</a></div></body></html>`;
        return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }

      if (method === 'GET' && path === '/api/get-seller') {
        const publicKey = url.searchParams.get('pk') || '';
        if (!publicKey) return jsonResponse({ success: false, error: 'Missing pk' }, 400);
        const seller = await getSellerDocumentByPublicKey(publicKey, env);
        if (!seller) return jsonResponse({ success: false, error: 'Seller not found' }, 404);
        const sellerName = getFirestoreValue(seller.name) || getFirestoreValue(seller.displayName) || getFirestoreValue(seller.email) || 'Seller';
        const codesLeft = Number(getFirestoreValue(seller.credits) || getFirestoreValue(seller.codes_left) || 0);
        return jsonResponse({ success: true, sellerName, codesLeft, pk: publicKey });
      }

      if (method === 'POST' && path === '/api/reserve-code') {
        const publicKey = url.searchParams.get('pk') || '';
        if (!publicKey) return jsonResponse({ success: false, error: 'Missing pk' }, 400);
        const reserve = await reserveSellerCode(publicKey, env);
        return jsonResponse(reserve);
      }

      if (method === 'GET' && path === '/api/download-apk') {
        const apkUrl = env.APK_DOWNLOAD_URL || 'https://wearai-app.vercel.app/wearai.apk';
        return Response.redirect(apkUrl, 302);
      }

      if (method === 'POST' && path === '/api/redeem') {
        const body = await request.json().catch(() => ({}));
        const token = body.token || body.download_token || '';
        const userId = body.user_id || body.userId || body.uid || 'guest';
        const code = body.code || '';
        if (!token && !code) return jsonResponse({ success: false, error: 'Missing token or code' }, 400);

        let result;
        if (token) result = await redeemReservedCodeByToken(token, userId, env);
        else {
          const fallback = await getSellerDocumentByPublicKey(code, env).catch(() => null);
          if (!fallback) return jsonResponse({ success: false, error: 'Code not found' }, 404);
          result = { success: true, code, sellerName: 'Seller', sellerPk: 'guest' };
        }
        return jsonResponse(result);
      }

      if (method === 'POST' && path === '/create-payment') return await handleCreatePayment(request, env);
      if (method === 'POST' && path === '/check-payment') return await handleCheckPayment(request, env);
      if (method === 'POST' && path === '/activate-subscription') return await handleActivateSubscription(request, env);
      if (method === 'POST' && path === '/redeem-business-code') return await handleRedeemBusinessCode(request, env);
      if (method === 'GET' && path === '/subscription-status') return await handleSubscriptionStatus(request, env);
      if (method === 'GET' && path === '/payment-history') return await handlePaymentHistory(request, env);
      if (method === 'POST' && path === '/api/generate-image') return await handleGenerateImage(request, env);

      return jsonResponse({ error: 'Route not found' }, 404);
    } catch (err) {
      console.error("Worker Error:", err.message, "\nStack:", err.stack);
      const status = err.message.includes('Unauthorized') ? 401 : (err.message.includes('not found') ? 404 : 500);
      return jsonResponse({ error: err.message, stack: err.stack }, status);
    }
  }
};
