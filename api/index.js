const axios = require('axios');

module.exports = async (req, res) => {
    // Only accept POST requests
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        // Read API Key from Environment Variables
        const apikey = process.env.NOWPAYMENTS_API_KEY;

        // ساخت درخواست با پارامترهای اضافی
        const requestBody = {
            price_amount: req.body.price_amount,
            price_currency: req.body.price_currency,
            pay_currency: req.body.pay_currency,
            order_id: req.body.order_id,
            ipn_callback_url: "https://wearai-app.vercel.app/api/ipn", // IPN webhook
            order_description: "WearAI Credits Purchase",
            is_fixed_rate: false,
            is_fee_paid_by_user: true
        };

        // Send request to NowPayments
        const response = await axios.post(
            'https://api.nowpayments.io/v1/payment',
            requestBody, // اینجا تغییر کرد
            {
                headers: {
                    'x-api-key': apikey,
                    'Content-Type': 'application/json'
                }
            }
        );

        // Return response to app
        res.status(200).json(response.data);

    } catch (error) {
        // Error handling
        console.error('NowPayments Error:', error.message);
        res.status(500).json({
            error: 'Payment creation failed',
            details: error.message
        });
    }
};
