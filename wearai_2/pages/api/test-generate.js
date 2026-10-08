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

        // give the test seller a few credits so we can prove exactly ONE is deducted
        await db.collection('sellers').doc(testUid).set(
            { credits: admin.firestore.FieldValue.increment(3), email: "test@test.com" },
            { merge: true }
        );

        const before = (await db.collection('sellers').doc(testUid).get()).data();
        result.credits_before = before ? before.credits : 0;

        // call the REAL generate-code endpoint
        const genResp = await axios.post("https://wearai-app.vercel.app/api/generate-code", {
            uid: testUid,
            email: "test@test.com"
        });
        result.generate_response = genResp.data;

        const after = (await db.collection('sellers').doc(testUid).get()).data();
        result.credits_after = after ? after.credits : 0;

        if (genResp.data && genResp.data.success) {
            const code = genResp.data.code;
            const inReferrals = await db.collection('referral_codes').doc(code).get();
            result.code_in_referral_codes = inReferrals.exists;
            result.referral_data = inReferrals.exists ? inReferrals.data() : null;
            const inCodes = await db.collection('codes').doc(code).get();
            result.code_in_codes = inCodes.exists;
        }

        result.verification =
            (result.credits_after === result.credits_before - 1 && result.code_in_referral_codes === true && result.code_in_codes === true)
                ? "SUCCESS: code created in BOTH collections and exactly 1 credit deducted"
                : "CHECK the values above";

        return res.status(200).json(result);
    } catch (error) {
        result.error = error.message;
        if (error.response) result.generate_error = error.response.data;
        return res.status(200).json(result);
    }
};
