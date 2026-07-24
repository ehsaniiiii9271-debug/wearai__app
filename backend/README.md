# FitAI Backend

A secure Cloudflare Workers backend for FitAI handling NOWPayments and Firestore operations.

## Features
- Complete NOWPayments integration (Invoice generation & polling).
- Secure Firebase Auth token validation (JWT RS256 validation).
- Firestore integration via OAuth2 Service Accounts REST API.
- Replay attack and duplicate prevention mechanism during activation.

## Setup Instructions

1. **Install Dependencies**
   Navigate to the backend folder and install the packages:
   ```bash
   cd backend
   npm install
   ```

2. **Configure Environment Variables in `wrangler.toml`**
   Update your `wrangler.toml` file with your specific `FIREBASE_PROJECT_ID` and ensure the placeholder for `NOWPAYMENTS_API_KEY` remains as is if deploying directly without Secrets, though Secrets are recommended.

3. **Set Secrets securely via Wrangler**
   Do NOT hardcode your API keys in the repository. Run these commands locally:
   ```bash
   npx wrangler secret put NOWPAYMENTS_API_KEY
   # (Paste your NOWPayments API Key when prompted)

   npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_BASE64
   # (Base64 encode your Firebase Service Account JSON file and paste it here)
   ```

4. **Deploy**
   Deploy the worker to Cloudflare:
   ```bash
   npm run deploy
   ```
