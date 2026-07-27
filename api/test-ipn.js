const admin = require('firebase-admin');
const axios = require('axios');

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n")
        })
    });
}

module.exports = async (req, res) => {
    const result = {};

    try {
        const db = admin.firestore();
        const testUid = "TEST_UID_123";
        const testOrderId = "TEST_ORD_" + Date.now();
        const creditsToAdd = 10;

        // 1) ساخت order جعلی (دقیقاً شبیه کاری که index.js بعداً خواهد کرد)
        await db.collection('orders').doc(testOrderId).set({
            orderId: testOrderId,
            uid: testUid,
            packId: "pack_1",
            creditsToAdd: creditsToAdd,
            amount: "20",
            status: "pending",
            credited: false,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
        result.step1_create_order = "OK (" + testOrderId + ")";

        // 2) خواندن credits فروشنده قبل از پرداخت
        const sellerRef = db.collection('sellers').doc(testUid);
        const beforeSnap = await sellerRef.get();
        const beforeCredits = beforeSnap.exists ? (beforeSnap.data().credits || 0) : 0;
        result.step2_credits_before = beforeCredits;

        // 3) شبیه‌سازی پیام NowPayments با صدا زدن واقعی ipn.js
        const ipnUrl = "https://wearai-app.vercel.app/api/ipn";
        const ipnResponse = await axios.post(ipnUrl, {
            order_id: testOrderId,
            payment_id: "test_pay_" + Date.now(),
            payment_status: "confirmed",
            pay_amount: 0.0105,
            pay_currency: "eth",
            price_amount: "20",
            price_currency: "usd"
        });
        result.step3_call_ipn = "OK (HTTP " + ipnResponse.status + ")";
        result.step3_ipn_response = ipnResponse.data;

        // 4) خواندن credits فروشنده بعد از پرداخت
        const afterSnap = await sellerRef.get();
        const afterCredits = afterSnap.exists ? (afterSnap.data().credits || 0) : 0;
        result.step4_credits_after = afterCredits;

        // 5) بررسی نهایی
        const expected = beforeCredits + creditsToAdd;
        result.step5_verification = (afterCredits === expected)
            ? "SUCCESS: credits correctly added (" + beforeCredits + " -> " + afterCredits + ")"
            : "FAILED: expected " + expected + " but got " + afterCredits;

        return res.status(200).json(result);

    } catch (error) {
        result.error = error.message;
        if (error.response) {
            result.ipn_error_response = error.response.data;
        }
        return res.status(200).json(result);
    }
};
