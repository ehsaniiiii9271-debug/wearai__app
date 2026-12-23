let axios = null;
try { axios = require('axios'); } catch (e) { console.error('axios require failed:', e.message); }
const urlMod = require('url');

const admin = require('firebase-admin');
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n")
        })
    });
}

// ۱ دلار = ۱ کد
// test_5 is the paid app Test Pack: $5 buys exactly 5 referral codes, plus the
// full buyer/seller preview already built into the web app. It is deliberately
// NOT free -- a brand pays before it can hand real codes to its customers.
const PACK_CREDITS = {
    test_5: 5,
    pack_1: 20, pack_2: 40, pack_3: 70, pack_4: 120,
    bulk_300: 300, bulk_500: 500, bulk_700: 700,
    bulk_1000: 1000, bulk_1500: 1500, bulk_3000: 3000
};

/**
 * The slider tab and the custom box have no fixed pack: the buyer picks the
 * amount, so the credits cannot come from the table above. They are one per
 * dollar -- the same ratio every listed pack already uses ($300 -> 300 codes).
 *
 * Without this an unknown pack id falls through to 0 credits, which would take
 * the money and credit nothing.
 */
function creditsFor(packId, priceAmount) {
    if (PACK_CREDITS[packId] !== undefined) return PACK_CREDITS[packId];
    const id = String(packId || '');
    if (id.startsWith('slider_tier_') || id === 'custom') {
        const amount = Math.floor(Number(priceAmount) || 0);
        return amount > 0 ? amount : 0;
    }
    return 0;
}

module.exports = async (req, res) => {
    if (req.method === 'GET') {
        const base = {
            ok: true, fn: 'index',
            axiosLoaded: !!axios,
            hasApiKey: !!process.env.NOWPAYMENTS_API_KEY,
            hasFirebase: !!process.env.FIREBASE_PROJECT_ID
        };
        const parsed = urlMod.parse(req.url || '', true);
        const isTest = (req.query && req.query.test === '1') || parsed.query.test === '1';
        if (isTest) {
            if (!axios) return res.status(200).json({ ...base, test: 'axios missing' });
            if (!process.env.NOWPAYMENTS_API_KEY) return res.status(200).json({ ...base, test: 'apikey missing' });
            try {
                const r = await axios.post('https://api.nowpayments.io/v1/payment', {
                    price_amount: "1", price_currency: "usd", pay_currency: "usdttrc20",
                    order_id: "TEST_" + Date.now(),
                    ipn_callback_url: "https://wearai-app.vercel.app/api/ipn",
                    order_description: "WearAI diagnostic", is_fixed_rate: false, is_fee_paid_by_user: true
                }, { headers: { 'x-api-key': process.env.NOWPAYMENTS_API_KEY, 'Content-Type': 'application/json' }, timeout: 8000 });
                return res.status(200).json({ ...base, test: 'NOWPAYMENTS_OK', sample: r.data });
            } catch (e) {
                return res.status(200).json({
                    ...base, test: 'NOWPAYMENTS_ERROR',
                    httpStatus: e.response ? e.response.status : null,
                    npError: e.response ? e.response.data : null,
                    msg: e.message
                });
            }
        }
        return res.status(200).json(base);
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        if (!axios) return res.status(500).json({ error: 'axios module not available on server' });
        const apikey = process.env.NOWPAYMENTS_API_KEY;
        if (!apikey) return res.status(500).json({ error: 'NOWPAYMENTS_API_KEY not set in Vercel env' });

        const body = req.body || {};
        const orderId = body.order_id;
        const uid = body.uid || "";
        const packId = body.pack_id || "";
        const creditsToAdd = creditsFor(packId, body.price_amount);

        if (orderId) {
            try {
                const db = admin.firestore();
                await db.collection('orders').doc(orderId).set({
                    orderId: orderId, uid: uid, packId: packId, creditsToAdd: creditsToAdd,
                    kind: String(packId) === 'buyer_code_7' ? 'buyer_code' : 'seller',
                    amount: body.price_amount || "", currency: body.price_currency || "",
                    status: "pending", credited: false,
                    createdAt: admin.firestore.FieldValue.serverTimestamp()
                });
            } catch (e) { console.error('order write failed:', e.message); }
        }

        const response = await axios.post('https://api.nowpayments.io/v1/payment', {
            price_amount: body.price_amount,
            price_currency: body.price_currency,
            pay_currency: body.pay_currency,
            order_id: orderId,
            ipn_callback_url: "https://wearai-app.vercel.app/api/ipn",
            order_description: "WearAI Credits Purchase",
            is_fixed_rate: false,
            is_fee_paid_by_user: true
        }, { headers: { 'x-api-key': apikey, 'Content-Type': 'application/json' }, timeout: 8000 });

        // Keep the NOWPayments payment id on the order. check-payment uses it to
        // ask NOWPayments directly whether this was paid, so a purchase no longer
        // depends on the IPN callback arriving (and therefore no longer depends
        // on NOWPAYMENTS_IPN_SECRET being configured).
        if (orderId && response.data?.payment_id) {
            try {
                await admin.firestore().collection('orders').doc(orderId).set({
                    paymentId: String(response.data.payment_id),
                    payAddress: response.data.pay_address || null,
                    payAmount: response.data.pay_amount || null,
                    payCurrency: response.data.pay_currency || null
                }, { merge: true });
            } catch (e) { console.error('order payment_id write failed:', e.message); }
        }

        res.status(200).json(response.data);
    } catch (error) {
        console.error('NowPayments Error:', error.message);
        res.status(500).json({ error: 'Payment creation failed', details: error.message });
    }
};
