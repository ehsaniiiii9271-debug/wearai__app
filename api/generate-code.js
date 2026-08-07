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

// 8-char uppercase code, same shape as the app
function makeCode() {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let code = "";
    for (let i = 0; i < 8; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const body = req.body || {};
        const uid = body.uid;
        const email = (body.email || "").toLowerCase();

        if (!uid) {
            return res.status(400).json({ error: 'uid is required' });
        }

        const db = admin.firestore();
        const sellerRef = db.collection('sellers').doc(uid);

// Generate a unique code
let code;
while (true) {
    code = makeCode();

    const exists = await db.collection("referral_codes").doc(code).get();

    if (!exists.exists) {
        break;
    }
}

        // Atomic: check credits -> write both collections -> deduct 1 credit
        await db.runTransaction(async (tx) => {
            const sellerSnap = await tx.get(sellerRef);
            const credits = sellerSnap.exists ? (Number(sellerSnap.data().credits) || 0) : 0;

            if (credits <= 0) {
                throw new Error('INSUFFICIENT_CREDITS');
            }

            // 1) referral_codes  (the app reads codes from here)
            tx.set(db.collection('referral_codes').doc(code), {
                code: code,
                creatorUid: uid,
                isUsed: false,
                usedByUid: null,
                createdAt: Date.now()          // Long millis, matches the app's ReferralCode
            });

            // 2) codes  (your critical request)
            tx.set(db.collection('codes').doc(code), {
                code: code,
                creatorUid: uid,
                creatorEmail: email,
                isUsed: false,
                usedByUid: null,
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            });

            // 3) deduct exactly one credit (server-side, can't be cheated)
            tx.set(sellerRef, {
                credits: admin.firestore.FieldValue.increment(-1)
            }, { merge: true });
        });

        return res.status(200).json({ success: true, code: code });

    } catch (error) {
        if (error.message === 'INSUFFICIENT_CREDITS') {
            return res.status(200).json({ success: false, error: 'Insufficient credits to generate a code.' });
        }
        console.error('generate-code error:', error.message);
        return res.status(500).json({ error: error.message });
    }
};
