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

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const data = req.body || {};
        console.log('IPN received:', JSON.stringify(data));

        const orderId = data.order_id;
        const status = data.payment_status;

        if (!orderId) {
            return res.status(400).json({ error: 'Missing order_id' });
        }

        const db = admin.firestore();
        const orderRef = db.collection('orders').doc(orderId);
        const orderSnap = await orderRef.get();

        if (!orderSnap.exists) {
            return res.status(404).json({ error: 'Order not found: ' + orderId });
        }

        const order = orderSnap.data();

        // ذخیرهٔ وضعیت پرداخت
        await orderRef.set({
            status: status,
            paymentId: data.payment_id || "",
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        // آیا پرداخت موفق است؟
        const isPaid = (status === 'confirmed' || status === 'finished');

        if (isPaid && order.credited !== true) {
            const creditsToAdd = Number(order.creditsToAdd) || 0;
            const uid = order.uid;

            if (uid && creditsToAdd > 0) {
                // اضافه کردن اعتبار به seller (به‌صورت atomic و امن)
                await db.collection('sellers').doc(uid).set({
                    credits: admin.firestore.FieldValue.increment(creditsToAdd)
                }, { merge: true });

                // علامت‌گذاری برای جلوگیری از اضافه شدن چندباره
                await orderRef.set({ credited: true }, { merge: true });

                console.log('Added ' + creditsToAdd + ' credits to seller ' + uid);
            }
        }

        return res.status(200).json({ success: true, status: status, credited: isPaid });

    } catch (error) {
        console.error('IPN Error:', error.message);
        return res.status(500).json({ error: error.message });
    }
};
