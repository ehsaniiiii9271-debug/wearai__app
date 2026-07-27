const admin = require('firebase-admin');

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
        })
    });
}

module.exports = async (req, res) => {
    try {
        const testOrderId = "TEST_ORDER_001";
        const db = admin.firestore();
        
        await db.collection('payments').doc(testOrderId).set({
            paymentId: "test_payment_123",
            orderId: testOrderId,
            status: "confirmed",
            payAmount: 0.01,
            payCurrency: "eth",
            priceAmount: "1",
            priceCurrency: "usd",
            payAddress: "0xTEST_ADDRESS",
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        res.status(200).json({ 
            success: true, 
            message: "Test payment saved to Firestore!",
            testOrderId: testOrderId,
            nextStep: "Now open in browser: /api/check-payment?order_id=TEST_ORDER_001"
        });
    } catch (error) {
        console.error('Test IPN Error:', error.message);
        res.status(500).json({ error: error.message });
    }
};
