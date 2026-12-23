const admin = require('firebase-admin');
const { isBuyerPack, settleBuyerOrder } = require('../../lib/buyer-code');
const crypto = require('crypto');

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n")
        })
    });
}

/**
 * NOWPayments signs each callback with HMAC-SHA512 over the JSON body with its
 * keys sorted, using the IPN secret, and sends it as `x-nowpayments-sig`.
 *
 * This endpoint used to read `payment_status` straight out of the request body
 * and credit the account, with no check of any kind. Anyone who could reach it
 * could POST { order_id, payment_status: "finished" } for an order they had just
 * created and be credited without paying -- the whole paid product for free.
 *
 * Fails closed: no secret configured means no callback is trusted. Set
 * NOWPAYMENTS_IPN_SECRET in Vercel (NOWPayments dashboard -> Settings -> IPN).
 */
function sortKeys(value) {
    if (Array.isArray(value)) return value.map(sortKeys);
    if (value && typeof value === 'object') {
        return Object.keys(value).sort().reduce((acc, key) => {
            acc[key] = sortKeys(value[key]);
            return acc;
        }, {});
    }
    return value;
}

function hasValidSignature(req) {
    const secret = process.env.NOWPAYMENTS_IPN_SECRET;
    if (!secret) return false;

    const provided = String(req.headers['x-nowpayments-sig'] || '');
    if (!provided) return false;

    const expected = crypto
        .createHmac('sha512', secret)
        .update(JSON.stringify(sortKeys(req.body || {})))
        .digest('hex');

    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    if (!hasValidSignature(req)) {
        console.warn('IPN rejected: missing or invalid signature');
        return res.status(401).json({ error: 'Invalid signature' });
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

            if (isBuyerPack(order.packId)) {
                // Buyer renewal pack: mint a fresh code + 10 try-ons, no seller credits.
                try {
                    const settled = await settleBuyerOrder(db, orderRef, order, status);
                    console.log('Buyer pack settled for', uid, '| code', settled.code, '| credited', settled.credited);
                } catch (buyerError) {
                    console.error('Buyer pack settle failed:', buyerError.message);
                }
            } else if (uid && creditsToAdd > 0) {
                // اضافه کردن اعتبار به seller (به‌صورت atomic و امن)
                await db.collection('sellers').doc(uid).set({
                    credits: admin.firestore.FieldValue.increment(creditsToAdd),
                    totalCredits: admin.firestore.FieldValue.increment(creditsToAdd)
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
