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
    const out = {};
    try {
        const db = admin.firestore();
        const sellerUid = "TEST_SELLER_REDEEM";
        const buyerUid = "TEST_BUYER_REDEEM";
        const code = "TESTCODE1";

        await db.collection('referral_codes').doc(code).set({
            code: code, creatorUid: sellerUid, isUsed: false, usedByUid: null, createdAt: Date.now()
        });
        await db.collection('codes').doc(code).set({
            code: code, creatorUid: sellerUid, creatorEmail: "seller@test.com", isUsed: false, usedByUid: null,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
        await db.collection('users').doc(buyerUid).set({ freeUsesRemaining: 0, email: "buyer@test.com" }, { merge: true });

        const before = (await db.collection('users').doc(buyerUid).get()).data();
        out.freeUses_before = before ? before.freeUsesRemaining : 0;

        const resp = await axios.post("https://wearai-app.vercel.app/api/redeem-code", { code: code, buyerUid: buyerUid });
        out.redeem_response = resp.data;

        const after = (await db.collection('users').doc(buyerUid).get()).data();
        out.freeUses_after = after ? after.freeUsesRemaining : 0;

        const refAfter = (await db.collection('referral_codes').doc(code).get()).data();
        out.code_isUsed = refAfter ? refAfter.isUsed : null;
        out.code_usedBy = refAfter ? refAfter.usedByUid : null;

        out.verification =
            (resp.data && resp.data.success === true && out.freeUses_after === out.freeUses_before + 5 && out.code_isUsed === true && out.code_usedBy === buyerUid)
                ? "SUCCESS: code marked USED and buyer got +5 free uses"
                : "CHECK the values above";

        return res.status(200).json(out);
    } catch (e) {
        out.error = e.message;
        if (e.response) out.redeem_error = e.response.data;
        return res.status(200).json(out);
    }
};
