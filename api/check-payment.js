const admin = require('firebase-admin');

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
    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const orderId = req.query.order_id;
        
        if (!orderId) {
            return res.status(400).json({ error: 'order_id is required' });
        }

        const db = admin.firestore();
        const doc = await db.collection('payments').doc(orderId).get();

        if (doc.exists) {
            const data = doc.data();
            res.status(200).json({
                status: data.status,
                paid: data.status === 'confirmed' || data.status === 'finished'
            });
        } else {
            res.status(404).json({ status: 'not_found', paid: false });
        }

    } catch (error) {
        console.error('Check payment error:', error.message);
        res.status(500).json({ error: 'Failed to check payment' });
    }
};
