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
const db = admin.firestore();

module.exports = async (req, res) => {
    const sellerId = String(req.query.s || req.query.sellerId || '').trim();
    if (!sellerId) return res.status(400).send('Invalid seller link');

    try {
        const sellerRef = db.collection('sellers').doc(sellerId);

        let assignedCode = null;

        await db.runTransaction(async (transaction) => {
            const sellerDoc = await transaction.get(sellerRef);
            if (!sellerDoc.exists) {
                throw new Error("Seller not found");
            }

            const data = sellerDoc.data();
            let credits = Math.max(0, Number(data.credits) || 0);
            let activeCodes = Array.isArray(data.active_codes) ? [...data.active_codes] : [];
            const newCodes = [];

            const addBatch = async () => {
                const batchSize = Math.min(10, credits);
                const batchCodes = [];
                for (let i = 0; i < batchSize; i++) {
                    let code = null;
                    for (let attempt = 0; attempt < 30; attempt++) {
                        const randomNum = Math.floor(100000 + Math.random() * 900000);
                        const candidate = `WA-${randomNum}`;
                        if (newCodes.includes(candidate) || batchCodes.includes(candidate)) continue;

                        const [referralSnapshot, codeSnapshot] = await Promise.all([
                            transaction.get(db.collection('referral_codes').doc(candidate)),
                            transaction.get(db.collection('codes').doc(candidate))
                        ]);
                        if (!referralSnapshot.exists && !codeSnapshot.exists) {
                            code = candidate;
                            break;
                        }
                    }
                    if (!code) throw new Error('Could not create a unique referral code');
                    batchCodes.push(code);
                }

                newCodes.push(...batchCodes);
                activeCodes.push(...batchCodes);
                credits -= batchSize;
            };

            if (activeCodes.length === 0 && credits > 0) await addBatch();

            if (activeCodes.length === 0) {
                throw new Error("Seller has no remaining credits or codes available");
            }

            // Allocate exactly one code to this visit; it stays redeemable until the buyer redeems it.
            assignedCode = activeCodes.shift();

            // Refill immediately after allocation leaves one code in the current batch.
            if (activeCodes.length <= 1 && credits > 0) await addBatch();

            const createdAt = admin.firestore.FieldValue.serverTimestamp();
            for (const code of new Set(newCodes)) {
                if (code === assignedCode) continue;
                const codeData = { code, creatorUid: sellerId, isUsed: false, usedByUid: null, createdAt };
                transaction.set(db.collection('codes').doc(code), codeData);
                transaction.set(db.collection('referral_codes').doc(code), codeData);
            }

            // Keep legacy active batches compatible with the app's referral-code redemption endpoint.
            const assignedCodeData = { code: assignedCode, creatorUid: sellerId, isUsed: false, usedByUid: null, createdAt };
            transaction.set(db.collection('codes').doc(assignedCode), assignedCodeData, { merge: true });
            transaction.set(db.collection('referral_codes').doc(assignedCode), assignedCodeData, { merge: true });

            // Update seller doc
            transaction.update(sellerRef, {
                credits: credits,
                active_codes: activeCodes
            });
        });

        const apkUrl = process.env.APK_DOWNLOAD_URL || "https://wearai-app.vercel.app/wearai.apk";
        const intentUrl = `intent://register?code=${encodeURIComponent(assignedCode)}#Intent;scheme=wearerai;package=com.aistudio.fitmirror.qwertx;end`;

        const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>WearAI - Your Exclusive Referral Code</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0F0F12; color: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; text-align: center; }
        .card { background: #1A1A22; border-radius: 20px; padding: 32px; max-width: 400px; width: 100%; box-shadow: 0 10px 30px rgba(0,0,0,0.5); border: 1px solid #2A2A35; box-sizing: border-box; }
        h1 { font-size: 26px; margin-bottom: 8px; color: #FFC107; letter-spacing: 1px; }
        p { color: #A0A0B0; font-size: 14px; line-height: 1.6; margin-bottom: 24px; }
        .code-box { background: #2A2A38; border: 2px dashed #FFC107; border-radius: 12px; padding: 16px; font-size: 28px; font-weight: bold; color: #FFC107; letter-spacing: 2px; margin-bottom: 20px; word-break: break-all; }
        .btn { display: block; width: 100%; padding: 14px 0; border-radius: 12px; font-weight: bold; text-decoration: none; margin-bottom: 12px; font-size: 16px; box-sizing: border-box; cursor: pointer; }
        .btn-primary { background: #FFC107; color: #101015; border: none; }
        .btn-secondary { background: #2A2A38; color: #FFFFFF; border: 1px solid #3A3A4A; }
    </style>
</head>
<body>
    <div class="card">
        <h1>WEARAI</h1>
        <p>Your exclusive referral code has been generated:</p>
        <div class="code-box" id="codeText">${assignedCode}</div>
        <button onclick="copyCode()" class="btn btn-primary" style="margin-bottom:12px;">Copy Code</button>
        <a href="${intentUrl}" class="btn btn-secondary">Open in WearAI App</a>
        <a href="${apkUrl}" class="btn btn-secondary">Download WearAI APK</a>
    </div>

    <script>
        function copyCode() {
            navigator.clipboard.writeText('${assignedCode}').then(function() {
                alert('Code copied! Paste it into the WearAI app.');
            }, function(err) {
                console.error('Could not copy text: ', err);
            });
        }

        // Try opening app automatically via Intent URL
        setTimeout(function() {
            window.location.href = "${intentUrl}";
        }, 500);
    </script>
</body>
</html>`;

        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(200).send(html);

    } catch (error) {
        console.error('Seller link error:', error);
        return res.status(500).send(`<!DOCTYPE html><html><body style="background:#0F0F12;color:#FFF;font-family:sans-serif;text-align:center;padding-top:50px;"><h2>Error: ${error.message}</h2></body></html>`);
    }
};
