const axios = require('axios');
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

// تعداد اعتبار هر پکیج — فقط سرور این را می‌داند (امن)
const PACK_CREDITS = {
    pack_1: 10,
    pack_2: 25,
    pack_3: 50,
    pack_4: 120
};

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const apikey = process.env.NOWPAYMENTS_API_KEY;
        const body = req.body || {};
        const orderId = body.order_id;
        const uid = body.uid || "";
        const packId = body.pack_id || "";
        const creditsToAdd = PACK_CREDITS[packId] || 0;

        // 1) ساخت سفارش در Firestore (قبل از NowPayments)
        if (orderId) {
            try {
                const db = admin.firestore();
                await db.collection('orders').doc(orderId).set({
                    orderId: orderId,
                    uid: uid,
                    packId: packId,
                    creditsToAdd: creditsToAdd,
                    amount: body.price_amount || "",
                    currency: body.price_currency || "",
                    status: "pending",
                    credited: false,
                    createdAt: admin.firestore.FieldValue.serverTimestamp()
                });
                console.log('Order created:', orderId, 'uid:', uid, 'creditsToAdd:', creditsToAdd);
            } catch (e) {
                console.error('Failed to create order:', e.message);
            }
        }

        // 2) فرستادن درخواست به NowPayments
        const requestBody = {
            price_amount: body.price_amount,
            price_currency: body.price_currency,
            pay_currency: body.pay_currency,
            order_id: orderId,
            ipn_callback_url: "https://wearai-app.vercel.app/api/ipn",
            order_description: "WearAI Credits Purchase",
            is_fixed_rate: false,
            is_fee_paid_by_user: true
        };

        const response = await axios.post(
            'https://api.nowpayments.io/v1/payment',
            requestBody,
            {
                headers: {
                    'x-api-key': apikey,
                    'Content-Type': 'application/json'
                }
            }
        );

        res.status(200).json(response.data);

    } catch (error) {
        console.error('NowPayments Error:', error.message);
        res.status(500).json({
            error: 'Payment creation failed',
            details: error.message
        });
    }
};
