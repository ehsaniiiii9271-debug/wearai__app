const linkPool = require('../../lib/link-pool');
const verifyEmail = require('../../lib/verify-email');
const { recordCustomer } = require('../../lib/customers');
const { verifyFirebaseRequest } = require('../../lib/supabase');

const PK_PATTERN = /^pk_live_[A-Za-z0-9_-]{1,}$/;
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;
const DEFAULT_ORIGIN = 'https://wearai-app.vercel.app';

/**
 * Buyer-facing entry point for the seller's public link.
 *
 * A code is only issued to a signed-in account whose address matches the one
 * being claimed. Before this, typing any address was enough: a made-up email
 * still consumed one of the seller's paid credits, and a script could walk the
 * link and drain the balance.
 *
 * Two ways in, and an ID token decides which is used:
 *
 *   1. Account flow (what the page does). The buyer signs in with email and
 *      password, or with Google, and the ID token is required here. Nothing is
 *      minted before the token checks out.
 *
 *   2. Confirmation-link flow, kept for when the buyer has no account. The
 *      server mails a single-use token and the page trades it back. It needs an
 *      email provider and a verified sending domain, so it only applies when one
 *      is configured and no ID token was sent.
 *
 * "One code per email" is enforced inside claimFromPool (it is idempotent), so a
 * double-tap or a reload can never spend a second code.
 */
function requestOrigin(req) {
    const host = String(req.headers?.['x-forwarded-host'] || req.headers?.host || '').split(',')[0].trim();
    if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return DEFAULT_ORIGIN;
    return `https://${host}`;
}

async function issueCode({ publicKey, email, res }) {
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

    // Subscribing the buyer to this seller is what makes the campaign screen
    // possible. It runs after the code is secured and is never allowed to fail
    // the request: a Firestore hiccup here must not cost the buyer their code.
    try {
        await recordCustomer({
            sellerUid: seller.uid,
            publicKey,
            email,
            code: claim.code,
            isNewClaim: !claim.alreadyClaimed
        });
    } catch (error) {
        console.error('Recording the customer failed:', error.message);
    }

    return res.status(200).json({
        success: true,
        code: claim.code,
        sellerName: linkPool.displayName(seller),
        alreadyClaimed: claim.alreadyClaimed,
        // Already redeemed in the app. The page uses this to hide the code
        // instead of showing something the app will refuse.
        alreadyUsed: claim.alreadyUsed === true
    });
}

/** The confirmation-link flow, used when no account is involved. */
async function handleConfirmationLink({ req, res, publicKey, email, verificationToken }) {
    // Step 1: no token yet, so mail one.
    if (!verificationToken) {
        const seller = await linkPool.findSellerByPublicKey(publicKey);
        if (!seller) {
            return res.status(404).json({ error: 'This referral link is no longer active.' });
        }

        let issued;
        try {
            issued = await linkPool.createVerificationToken({ publicKey, email });
        } catch (error) {
            if (String(error.message).includes('RATE_LIMITED')) {
                return res.status(429).json({
                    error: 'We just sent a link to that address. Please check your inbox.',
                    retryAfterSeconds: error.retryAfterSeconds || 60
                });
            }
            throw error;
        }

        const confirmUrl = `${requestOrigin(req)}/r?pk=${encodeURIComponent(publicKey)}` +
            `&vc=${encodeURIComponent(issued.token)}&email=${encodeURIComponent(email)}`;

        try {
            await verifyEmail.sendVerificationLink({
                to: email,
                confirmUrl,
                sellerName: linkPool.displayName(seller),
                minutes: Math.round(linkPool.VERIFY_TTL_MS / 60000)
            });
        } catch (error) {
            // Never fall through to issuing a code: an unconfirmed address must
            // not cost the seller a credit.
            console.error('confirmation email failed:', error.message);
            return res.status(502).json({ error: 'We could not send the confirmation email. Please try again.' });
        }

        return res.status(200).json({ success: true, step: 'verify', emailedTo: email });
    }

    // Step 2: the token came back, so the address is proven.
    try {
        await linkPool.consumeVerificationToken({ publicKey, token: verificationToken, email });
    } catch (error) {
        const reason = String(error.message);
        if (reason.includes('EMAIL_MISMATCH')) {
            return res.status(403).json({ error: 'The confirmed email does not match the address you entered.' });
        }
        return res.status(403).json({
            error: reason.includes('EXPIRED_TOKEN')
                ? 'That confirmation link has expired. Please request a new one.'
                : 'That confirmation link is not valid. Please request a new one.'
        });
    }
    return issueCode({ publicKey, email, res });
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const publicKey = String(req.body?.pk || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const verificationToken = String(req.body?.vc || '').trim();

    if (!PK_PATTERN.test(publicKey)) return res.status(400).json({ error: 'Invalid seller key' });
    if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    // An ID token means the buyer signed in, so the account flow owns the request
    // even when an email provider is configured for the other flow.
    const hasIdToken = /^Bearer\s+\S+/i.test(String(req.headers?.authorization || ''));

    try {
        if (hasIdToken) {
            let decoded;
            try {
                decoded = await verifyFirebaseRequest(req);
            } catch (error) {
                return res.status(401).json({ error: 'Sign in first, then try again.' });
            }

            const signedInEmail = String(decoded?.email || '').trim().toLowerCase();
            if (!signedInEmail || signedInEmail !== email) {
                return res.status(403).json({ error: 'The signed-in account does not match the address being claimed.' });
            }

            // Google sign-ins arrive with a confirmed address; an email/password
            // account does not, and there is no way to confirm it without a
            // sending domain. Requiring it by default would dead-end every buyer
            // who has no Google account, so it is opt-in: set
            // REQUIRE_VERIFIED_EMAIL=true once a provider is configured and you
            // would rather only accept Google (or already-confirmed) accounts.
            if (process.env.REQUIRE_VERIFIED_EMAIL === 'true' && decoded?.email_verified !== true) {
                return res.status(403).json({ error: 'Confirm your email address first, or sign in with Google.' });
            }

            return issueCode({ publicKey, email, res });
        }

        if (verifyEmail.isConfigured()) {
            return handleConfirmationLink({ req, res, publicKey, email, verificationToken });
        }

        return res.status(401).json({ error: 'Sign in first, then try again.' });
    } catch (error) {
        console.error('Link code claim failed:', error.message);
        return res.status(500).json({ error: 'We could not issue a code right now.' });
    }
};
