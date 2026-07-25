const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// NowPayments Proxy
app.post('/api/create-payment', async (req, res) => {
  try {
    const apiKey = process.env.NOWPAYMENTS_API_KEY;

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

    res.json(response.data);
  } catch (error) {
    console.error('NowPayments Error:', error.message);
    res.status(500).json({
      error: 'Payment creation failed',
      details: error.message
    });
  }
});

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'WearAI Proxy is running!' });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});