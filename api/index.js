const axios = require('axios');

module.exports = async (req, res) => {
  // Only accept POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Read API Key from Environment Variables
    const apiKey = process.env.NOWPAYMENTS_API_KEY;

    // Send request to NowPayments
    const response = await axios.post(
      'https://api.nowpayments.io/v1/payment',
      req.body,
      {
        headers: {
          'x-api-key': apiKey,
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