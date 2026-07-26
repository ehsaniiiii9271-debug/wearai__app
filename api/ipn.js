const admin = require('firebase-admin');

// Initialize Firebase Admin
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
        }),
        databaseURL: process.env.FIREBASE_DATABASE_URL
    });
}

module.exports = async (req, res) => {
    // Only accept POST requests
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const paymentData = req.body;
        
        console.log('IPN Received:', JSON.stringify(paymentData));

        // NowPayments sends payment status updates
        const paymentId = paymentData.payment_id;
        const paymentStatus = paymentData.payment_status;
        const orderId = paymentData.order_id;

        // Save to Firebase
        const db = admin.firestore();
        
        await db.collection('payments').doc(orderId).set({
            paymentId: paymentId,
            orderId: orderId,
            status: paymentStatus,
            payAmount: paymentData.pay_amount,
            payCurrency: paymentData.pay_currency,
            priceAmount: paymentData.price_amount,
            priceCurrency: paymentData.price_currency,
            payAddress: paymentData.pay_address,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        console.log(`Payment ${orderId} saved with status: ${paymentStatus}`);

        res.status(200).json({ success: true });

    } catch (error) {
        console.error('IPN Error:', error.message);
        res.status(500).json({ error: 'IPN processing failed' });
    }
};
