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

const { isBuyerPack, settleBuyerOrder } = require('../../lib/buyer-code');

const PAID_STATUSES = ['confirmed', 'finished'];

/**
 * Polled by the app after checkout.
 *
 * It used to read only the Firestore order, which the IPN callback was
 * responsible for updating. That made a purchase depend on the webhook: if
 * NOWPayments could not reach /api/ipn -- or if the IPN secret was not
 * configured and the callback was rejected -- the buyer paid and never got
 * credits.
 *
 * Now, when the order is still pending and we know the NOWPayments payment id,
 * this asks NOWPayments directly and settles the order itself. The API key is
 * enough; no IPN secret involved. Crediting is idempotent through the
 * `credited` flag, so a webhook arriving at the same time cannot double-pay.
 */
async function fetchNowPayment(paymentId) {
    const apikey = process.env.NOWPAYMENTS_API_KEY;
    if (!apikey || !paymentId) return null;
    try {
        const response = await fetch(`https://api.nowpayments.io/v1/payment/${encodeURIComponent(paymentId)}`, {
            headers: { 'x-api-key': apikey }
        });
        if (!response.ok) return null;
        return await response.json();
    } catch (error) {
        console.error('NOWPayments lookup failed:', error.message);
        return null;
    }
}

async function settle(db, orderRef, order, paymentStatus) {
    const isPaid = PAID_STATUSES.includes(paymentStatus);
    if (!isPaid) return { status: paymentStatus, credited: false };

    await orderRef.set({ status: paymentStatus }, { merge: true });

    if (order.credited === true) {
        return { status: paymentStatus, credited: true, code: order.buyerCode || null };
    }

    // Buyer renewal pack ($7 -> one fresh code + 10 try-ons): no seller credits.
    if (isBuyerPack(order.packId)) {
        return settleBuyerOrder(db, orderRef, order, paymentStatus);
    }

    const creditsToAdd = Number(order.creditsToAdd) || 0;
    const uid = order.uid;
    if (!uid || creditsToAdd <= 0) return { status: paymentStatus, credited: false };

    // Same guard as ipn.js: only the first caller flips `credited`.
    const fresh = await db.runTransaction(async (tx) => {
        const snap = await tx.get(orderRef);
        const current = snap.data() || {};
        if (current.credited === true) return false;
        tx.set(orderRef, { credited: true, status: paymentStatus }, { merge: true });
        tx.set(db.collection('sellers').doc(uid), {
            credits: admin.firestore.FieldValue.increment(creditsToAdd),
            totalCredits: admin.firestore.FieldValue.increment(creditsToAdd)
        }, { merge: true });
        return true;
    });

    return { status: paymentStatus, credited: fresh };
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
        const orderRef = db.collection('orders').doc(orderId);
        const doc = await orderRef.get();

        if (!doc.exists) {
            return res.status(404).json({ status: 'not_found', paid: false });
        }

        const order = doc.data() || {};

        if (PAID_STATUSES.includes(order.status)) {
            return res.status(200).json({
                status: order.status,
                paid: true,
                credited: order.credited === true,
                code: order.buyerCode || null
            });
        }

        const payment = await fetchNowPayment(order.paymentId);
        if (!payment) {
            return res.status(200).json({
                status: order.status || 'pending',
                paid: false,
                credited: false
            });
        }

        const settled = await settle(db, orderRef, order, payment.payment_status);
        return res.status(200).json({
            status: settled.status,
            paid: PAID_STATUSES.includes(settled.status),
            credited: settled.credited,
            code: settled.code || null
        });

    } catch (error) {
        console.error('Check payment error:', error.message);
        return res.status(500).json({ error: error.message });
    }
};
