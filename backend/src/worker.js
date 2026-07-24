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

  // Skip NOWPayments and generate a manual invoice ID
  const manualInvoiceId = `INV_MANUAL_${Date.now()}_${userId.slice(0, 5)}`;
  const myWalletAddress = 'TFqwmfURTMW6ksMZ6z8cWrpUUE3JbHMV8e';

  await setFirestoreDocument('payments', manualInvoiceId, {
    userId: { stringValue: userId },
    planId: { stringValue: plan_id },
    invoiceId: { stringValue: manualInvoiceId },
    payment_status: { stringValue: 'waiting' },
    amount: { doubleValue: plan.price },
    currency: { stringValue: 'USDT' },
    network: { stringValue: 'TRC20' },
    wallet_address: { stringValue: myWalletAddress },
    created_at: { timestampValue: new Date().toISOString() }
  }, env);

  return jsonResponse({
    invoice_id: manualInvoiceId,
    payment_status: 'waiting',
    wallet_address: myWalletAddress,
    amount: plan.price,
    currency: 'USDT',
    network: 'TRC20',
    payment_url: '',
    expiration_time: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  });
}

async function handleCheckPayment(request, env) {
  const userId = await verifyAuth(request, env);
  const { invoice_id } = await request.json();

  if (!invoice_id) throw new Error('Missing invoice_id');

  const status = 'claimed_paid';

  await updateFirestoreDocument('payments', invoice_id, {
    payment_status: { stringValue: status },
    claimed_at: { timestampValue: new Date().toISOString() }
  }, env);

  return jsonResponse({ invoice_id, status });
}

async function handleActivateSubscription(request, env) {
  const userId = await verifyAuth(request, env);
  const { invoice_id, plan_id } = await request.json();

  const npResponse = await fetch(`https://api.nowpayments.io/v1/payment/${invoice_id}`, {
    headers: { 'x-api-key': env.NOWPAYMENTS_API_KEY }
  });
  const paymentData = await npResponse.json();
  
  if (paymentData.payment_status !== 'finished') {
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
