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

        // صدا زدن واقعی index.js
        const createResp = await axios.post("https://wearai-app.vercel.app/api/index", {
            price_amount: "20",
            price_currency: "usd",
            pay_currency: "eth",
            order_id: testOrderId,
            uid: testUid,
            pack_id: "pack_1"
        });
        result.step1_call_index = "OK (HTTP " + createResp.status + ")";
        result.step1_has_pay_address = !!createResp.data.pay_address;
        result.step1_pay_address = createResp.data.pay_address || "(none)";

        // چک کردن سفارش در Firestore
        const orderSnap = await db.collection('orders').doc(testOrderId).get();
        if (orderSnap.exists) {
            const o = orderSnap.data();
            result.step2_order_exists = "OK";
            result.step2_uid = o.uid;
            result.step2_packId = o.packId;
            result.step2_creditsToAdd = o.creditsToAdd;
            result.step2_status = o.status;
            result.step2_verification = (o.uid === testUid && o.packId === "pack_1" && o.creditsToAdd === 10)
                ? "SUCCESS: order created correctly with creditsToAdd=10"
                : "FAILED: order fields mismatch";
            result.order_id_for_next_test = testOrderId;
        } else {
            result.step2_order_exists = "FAILED: order not found in Firestore";
        }

        return res.status(200).json(result);
    } catch (error) {
        result.error = error.message;
        if (error.response) {
            result.index_error_status = error.response.status;
            result.index_error_data = error.response.data;
        }
        return res.status(200).json(result);
    }
};
