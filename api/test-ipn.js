module.exports = async (req, res) => {
    const result = {};

    // 1) چک کردن متغیرهای محیطی
    result.env_check = {
        FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID
            ? "SET (" + process.env.FIREBASE_PROJECT_ID + ")"
            : "MISSING",
        FIREBASE_CLIENT_EMAIL: process.env.FIREBASE_CLIENT_EMAIL
            ? "SET (" + process.env.FIREBASE_CLIENT_EMAIL.substring(0, 12) + "...)"
            : "MISSING",
        FIREBASE_PRIVATE_KEY: process.env.FIREBASE_PRIVATE_KEY
            ? "SET (length=" + process.env.FIREBASE_PRIVATE_KEY.length +
              ", has_BEGIN=" + process.env.FIREBASE_PRIVATE_KEY.includes("BEGIN PRIVATE KEY") +
              ", has_END=" + process.env.FIREBASE_PRIVATE_KEY.includes("END PRIVATE KEY") + ")"
            : "MISSING"
    };

    // 2) چک کردن نصب بودن firebase-admin
    let admin;
    try {
        admin = require('firebase-admin');
        result.require_firebase_admin = "OK";
    } catch (e) {
        result.require_firebase_admin = "FAILED: " + e.message;
        return res.status(200).json(result);
    }

    // 3) چک کردن initialize
    try {
        if (!admin.apps.length) {
            admin.initializeApp({
                credential: admin.credential.cert({
                    projectId: process.env.FIREBASE_PROJECT_ID,
                    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                    privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n")
                })
            });
        }
        result.init_firebase = "OK";
    } catch (e) {
        result.init_firebase = "FAILED: " + e.message;
        return res.status(200).json(result);
    }

    // 4) چک کردن نوشتن در Firestore
    try {
        const db = admin.firestore();
        await db.collection('payments').doc('TEST_ORDER_001').set({
            paymentId: "test_payment_123",
            orderId: "TEST_ORDER_001",
            status: "confirmed",
            payAmount: 0.01,
            payCurrency: "eth",
            priceAmount: "1",
            priceCurrency: "usd",
            payAddress: "0xTEST_ADDRESS",
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        result.firestore_write = "OK";
    } catch (e) {
        result.firestore_write = "FAILED: " + e.message;
    }

    return res.status(200).json(result);
};
