const linkPool = require('../../lib/link-pool');

const PK_PATTERN = /^pk_live_[A-Za-z0-9_-]{1,}$/;
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

// Buyer-facing entry point for the seller's public link. Deliberately narrow: it
// takes an email and returns one code. No session, no password, no redirect into
// the app -- the buyer stays on the seller's page.
//
// "One code per email" is enforced inside claimFromPool (it is idempotent), not
// here, so a double-tap or a reload can never spend a second code.
module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const publicKey = String(req.body?.pk || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!PK_PATTERN.test(publicKey)) return res.status(400).json({ error: 'Invalid seller key' });
    if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    try {
        const seller = await linkPool.findSellerByPublicKey(publicKey);
        if (!seller) {
            return res.status(404).json({ error: 'This referral link is no longer active.' });
        }

        // Bootstrap only. The batch is meant to visibly drain 10 -> 9 -> ... -> 1
        // and only then be restocked, so topping it up on every claim would pin it
        // at 9 forever and the seller would never see the recharge.
        const before = await linkPool.readPool(publicKey);
        if (before.open.length === 0) {
            await linkPool.mintIntoPool({
                publicKey,
                uid: seller.uid,
                email: seller.email,
                target: linkPool.BATCH_SIZE
            });
        }

        let claim;
        try {
            claim = await linkPool.claimFromPool({ publicKey, email });
        } catch (error) {
            if (String(error.message).includes('NO_CODES_AVAILABLE')) {
                return res.status(409).json({ error: 'No codes are available on this link right now.' });
            }
            throw error;
        }

        // Auto top-up. Reading the pool again (rather than assuming) keeps this
        // correct when several buyers claim at the same moment.
        if (!claim.alreadyClaimed) {
            const after = await linkPool.readPool(publicKey);
            if (after.open.length <= linkPool.REFILL_AT) {
                await linkPool.mintIntoPool({
                    publicKey,
                    uid: seller.uid,
                    email: seller.email,
                    target: linkPool.BATCH_SIZE
                });
            }
        }

        return res.status(200).json({
            success: true,
            code: claim.code,
            sellerName: linkPool.displayName(seller),
            alreadyClaimed: claim.alreadyClaimed
        });
    } catch (error) {
        console.error('Link code claim failed:', error.message);
        return res.status(500).json({ error: 'We could not issue a code right now.' });
    }
};
