# Firebase Environment Variables Setup

You need to set these environment variables in your Vercel project for the referral link and code generation to work.

## Required Environment Variables

Go to: **Vercel Dashboard → Your Project → Settings → Environment Variables**

### Firebase Configuration
Add these variables:

1. **FIREBASE_PROJECT_ID**
   - Your Firebase project ID
   - Example: `wearai-app-12345`

2. **FIREBASE_CLIENT_EMAIL**
   - Service account email
   - Example: `firebase-adminsdk-xxxxx@wearai-app-12345.iam.gserviceaccount.com`

3. **FIREBASE_PRIVATE_KEY**
   - Your service account private key
   - **Important:** Replace `\n` with actual newlines when pasting
   - The entire key including `-----BEGIN PRIVATE KEY-----` and `-----END PRIVATE KEY-----`

### How to Get These Values

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project
3. Go to **Project Settings** (gear icon)
4. Go to **Service accounts** tab
5. Click **Generate new private key**
6. Download the JSON file
7. Open the JSON file and copy:
   - `project_id` → FIREBASE_PROJECT_ID
   - `client_email` → FIREBASE_CLIENT_EMAIL
   - `private_key` → FIREBASE_PRIVATE_KEY

### Important Notes

- **FIREBASE_PRIVATE_KEY** must include the newlines properly
- In Vercel, paste the entire key as-is with `\n` characters
- Never commit these values to git
- These are server-side only - never add to Android app

### Additional Variables (if using Supabase)

These are also needed for the customer email campaigns:

- **SUPABASE_URL**
- **SUPABASE_SERVICE_ROLE_KEY**
- **RESEND_API_KEY**
- **RESEND_FROM_EMAIL**

## After Setting Variables

1. Redeploy your Vercel project
2. The referral link will start working
3. Code generation will work
4. Link provisioning will work

## Testing

After deployment, test:
1. Open Seller Dashboard in the app
2. You should see "Your Referral Link" with your unique link
3. Click "GENERATE 30 CODES" - it should work
4. Copy the link and open it in a browser
5. Enter an email - you should receive a code
