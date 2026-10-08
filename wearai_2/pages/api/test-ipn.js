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
        const queryOrderId = req.query.order_id;

        let testOrderId;
        let creditsToAdd = 10;
        let testUid = "TEST_UID_123";

        if (queryOrderId) {
            // حالت A: یک سفارش موجود را تأیید کن
            testOrderId = queryOrderId;
            const orderSnap = await db.collection('orders').doc(testOrderId).get();
            if (!orderSnap.exists) {
                return res.status(200).json({ error: "order_id not found: " + testOrderId });
            }
            const o = orderSnap.data();
            testUid = o.uid;
            creditsToAdd = o.creditsToAdd || 0;
            result.mode = "confirm existing order";
        } else {
            // حالت B: ساخت سفارش تستی
            testOrderId = "TEST_ORD_" + Date.now();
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
            result.mode = "created test order";
        }

        result.order_id = testOrderId;
        result.uid = testUid;
        result.creditsToAdd = creditsToAdd;

        const sellerRef = db.collection('sellers').doc(testUid);
        const beforeSnap = await sellerRef.get();
        const beforeCredits = beforeSnap.exists ? (beforeSnap.data().credits || 0) : 0;
        result.credits_before = beforeCredits;

        const ipnResp = await axios.post("https://wearai-app.vercel.app/api/ipn", {
            order_id: testOrderId,
            payment_id: "test_pay_" + Date.now(),
            payment_status: "confirmed",
            pay_amount: 0.0105,
            pay_currency: "eth",
            price_amount: "20",
            price_currency: "usd"
        });
        result.ipn_response = ipnResp.data;

        const afterSnap = await sellerRef.get();
        const afterCredits = afterSnap.exists ? (afterSnap.data().credits || 0) : 0;
        result.credits_after = afterCredits;

        const expected = beforeCredits + creditsToAdd;
        result.verification = (afterCredits === expected)
            ? "SUCCESS: credits correctly added (" + beforeCredits + " -> " + afterCredits + ")"
            : "FAILED: expected " + expected + " but got " + afterCredits;

        return res.status(200).json(result);
    } catch (error) {
        result.error = error.message;
        if (error.response) result.ipn_error = error.response.data;
        return res.status(200).json(result);
    }
};
