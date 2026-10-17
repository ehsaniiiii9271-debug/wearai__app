const { verifyFirebaseRequest } = require('../../lib/supabase');
const { listCustomers, countCustomers } = require('../../lib/customers');

/**
 * The seller's audience, for the "My Customers" tab.
 *
 * Every address here came in through the seller's referral link and was issued
 * a code. The list is what makes the campaign screen meaningful: without it the
 * seller was composing emails to a table nothing ever wrote to.
 *
 * GET only. Returns a count plus the newest addresses, capped so a seller with
 * thousands of customers does not get a multi-megabyte response on a phone.
 */
const MAX_LISTED = 200;

module.exports = async (req, res) => {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const user = await verifyFirebaseRequest(req);

        const [customers, total] = await Promise.all([
            listCustomers(user.uid, MAX_LISTED),
            countCustomers(user.uid)
        ]);

        return res.status(200).json({
            success: true,
            count: total,
            shown: customers.length,
            customers: customers.map((customer) => ({
                email: customer.email,
                firstClaimedAt: customer.firstClaimedAt || null,
                lastClaimedAt: customer.lastClaimedAt || null,
                code: customer.code || null
            }))
        });
    } catch (error) {
        console.error('Listing customers failed:', error.message);
        const status = error.message.includes('token') || error.message.includes('Firebase') ? 401 : 500;
        return res.status(status).json({
            error: status === 401 ? 'Authentication failed' : 'Could not load customers'
        });
    }
};
