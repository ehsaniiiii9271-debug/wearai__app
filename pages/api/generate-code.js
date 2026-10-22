const { admin, verifyFirebaseRequest } = require('../../lib/supabase');

// Firestore allows 500 writes per transaction and each code is two writes, so
// 100 is the ceiling. Bigger packs are generated in several presses.
const BATCH_SIZE = 100;
// No 0/O or 1/I: sellers read these codes out to customers, and those pairs are
// indistinguishable in most fonts. Matches lib/link-pool.js.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode() {
    let code = '';
    for (let i = 0; i < 8; i++) {
        code += CODE_ALPHABET.charAt(Math.floor(Math.random() * CODE_ALPHABET.length));
    }
    return code;
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }

    try {
        console.log('generate-code body:', req.body); // این Request Body رو تو لاگ نشون میده

        const user = await verifyFirebaseRequest(req);

        // فیکس شد: اگه اپ count نفرستاد، پیشفرض 30 میذاریم
        let requestedCount = Number(req.body?.count);
        if (isNaN(requestedCount) || requestedCount <= 0) {
            requestedCount = BATCH_SIZE;
        }

        if (requestedCount > BATCH_SIZE) {
            return res.status(400).json({
                success: false,
                error: `Maximum ${BATCH_SIZE} codes per request.`
            });
        }

        if (!user.email) {
            return res.status(400).json({ success: false, error: 'Seller email is unavailable.' });
        }

        const db = admin.firestore();
        const sellerRef = db.collection('sellers').doc(user.uid);
        let generatedCodes = [];
        let creditsAfter = null;

        await db.runTransaction(async (transaction) => {
            const sellerSnapshot = await transaction.get(sellerRef);
            const credits = Number(sellerSnapshot.data()?.credits || 0);
            if (!sellerSnapshot.exists || credits <= 0) {
                const error = new Error('INSUFFICIENT_CREDITS');
                error.statusCode = 409;
                throw error;
            }

            const countToGenerate = Math.min(requestedCount, credits, BATCH_SIZE);

            const selectedCodes = [];
            for (let i = 0; i < countToGenerate; i++) {
                let selectedCode = null;
                for (let attempt = 0; attempt < 30 && selectedCode === null; attempt++) {
                    const candidate = makeCode();
                    if (selectedCodes.includes(candidate)) continue;

                    const [referralSnapshot, codeSnapshot] = await Promise.all([
                        transaction.get(db.collection('referral_codes').doc(candidate)),
                        transaction.get(db.collection('codes').doc(candidate))
                    ]);
                    if (!referralSnapshot.exists && !codeSnapshot.exists) selectedCode = candidate;
                }
                if (!selectedCode) throw new Error('Could not create a unique batch of referral codes.');
                selectedCodes.push(selectedCode);
            }

            const createdAt = Date.now();
            for (const code of selectedCodes) {
                transaction.set(db.collection('referral_codes').doc(code), {
                    code,
                    creatorUid: user.uid,
                    creatorEmail: user.email.toLowerCase(),
                    isUsed: false,
                    usedByUid: null,
                    usedByEmail: null,
                    createdAt
                });
                transaction.set(db.collection('codes').doc(code), {
                    code,
                    creatorUid: user.uid,
                    creatorEmail: user.email.toLowerCase(),
                    isUsed: false,
                    usedByUid: null,
                    usedByEmail: null,
                    createdAt: admin.firestore.FieldValue.serverTimestamp()
                });
            }

            creditsAfter = credits - countToGenerate;
            transaction.update(sellerRef, { credits: creditsAfter });
            generatedCodes = selectedCodes;
        });

        // `credits` is the balance written inside the transaction. Returning it lets
        // the app show the truth instead of re-reading and possibly getting a
        // cached document.
        return res.status(200).json({
            success: true,
            codes: generatedCodes,
            count: generatedCodes.length,
            credits: generatedCodes.length > 0 ? Math.max(0, creditsAfter) : undefined
        });
    } catch (error) {
        if (error.message === 'INSUFFICIENT_CREDITS') {
            return res.status(409).json({ success: false, error: 'No credits available.' });
        }

        const statusCode = error.statusCode || (
            error.message?.toLowerCase().includes('token') || error.message?.toLowerCase().includes('firebase')
                ? 401
                : 500
        );
        console.error('generate-code batch error:', error.message);
        return res.status(statusCode).json({
            success: false,
            error: statusCode === 401 ? 'Authentication failed.' : 'Could not generate referral codes.'
        });
    }
};