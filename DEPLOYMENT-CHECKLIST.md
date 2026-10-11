# WearAI Deployment Checklist

## ✅ Completed Security & Cleanup Tasks

### 1. Code Changes Committed
- ✅ Implemented batch code generation (30 codes at once) with Firebase authentication
- ✅ Added Firebase ID token verification to all API endpoints
- ✅ Server now deducts credits atomically in transaction
- ✅ Android app uses Firebase token for authentication
- ✅ Removed client-side Firestore writes for security
- ✅ Added comprehensive test coverage for batch generation
- ✅ Improved error handling and security checks

### 2. Security Audit
- ✅ No hardcoded API keys or secrets found in source code
- ✅ All sensitive data uses environment variables or local.properties
- ✅ Firebase credentials are read from environment variables
- ✅ Supabase keys are read from local.properties (gitignored)

### 3. Repository Cleanup
- ✅ Deleted crash log files (hs_err_pid*.log, replay_pid*.log)
- ✅ Fixed corrupted .gitignore encoding
- ✅ Removed .next/ and node_modules/ from git tracking (27,846 files removed)
- ✅ Repository size reduced significantly (4.8MB deletions)

### 4. Build Configuration Review
- ✅ Release build properly configured with:
  - Code minification enabled (ProGuard/R8)
  - Resource shrinking enabled
  - V1, V2, V3, V4 signing enabled
  - Mandatory release signing (fails if keystore missing)
  - Environment variable support for CI/CD

## ⚠️ Before Release - Required Actions

### 1. Android Release Build Setup
You need to create a release keystore for signing the APK/AAB:

```bash
# Generate a release keystore
keytool -genkey -v -keystore my-upload-key.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

Then set one of these options:
- **Option A (CI/CD):** Set environment variables:
  - `KEYSTORE_PATH=/path/to/my-upload-key.jks`
  - `STORE_PASSWORD=your_keystore_password`
  - `KEY_ALIAS=upload`
  - `KEY_PASSWORD=your_key_password`

- **Option B (Local):** Create `keystore.properties` file (gitignored):
  ```properties
  storeFile=my-upload-key.jks
  storePassword=your_keystore_password
  keyAlias=upload
  keyPassword=your_key_password
  ```

### 2. Environment Variables for Vercel Deployment
Set these in Vercel project settings:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only)
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`

### 3. Build Release APK/AAB
```bash
# Build release APK
.\gradlew.bat assembleRelease

# Build release AAB (for Google Play)
.\gradlew.bat bundleRelease
```

The output will be in:
- APK: `app/build/outputs/apk/release/app-release.apk`
- AAB: `app/build/outputs/bundle/release/app-release.aab`

### 4. Next.js Production Build
```bash
npm run build
```

This is already working (tested successfully).

## 📋 Git Status
```
On branch master
nothing to commit, working tree clean
```

## 🔐 Security Notes
- ✅ `.env` file is gitignored
- ✅ `local.properties` is gitignored
- ✅ `keystore.properties` is gitignored
- ✅ All keystore files (*.jks, *.keystore) are gitignored
- ✅ Google Services JSON is gitignored
- ✅ Secrets properties files are gitignored
- ✅ Build artifacts (*.apk, *.aab) are gitignored

## 🚀 Deployment Steps

### For Vercel (Web API)
1. Connect GitHub repository to Vercel
2. Set environment variables in Vercel dashboard
3. Deploy (automatic on push)

### For Google Play Store
1. Generate release keystore (see above)
2. Build release AAB: `.\gradlew.bat bundleRelease`
3. Upload AAB to Google Play Console
4. Complete store listing and screenshots
5. Submit for review

### For Direct APK Distribution
1. Generate release keystore (see above)
2. Build release APK: `.\gradlew.bat assembleRelease`
3. Upload APK to your distribution platform

## 📝 Notes
- The project uses Firebase Authentication for API security
- All sensitive operations require Firebase ID tokens
- Code generation now creates 30 codes at once (batch)
- Credits are deducted atomically server-side
- The `pk_live_...` key is generated server-side for security
- Firebase keys are read from environment variables for CI/CD compatibility
