# Vercel Environment Variables

Copy these into Vercel Dashboard → Your Project → Settings → Environment Variables

## Firebase Configuration

```
FIREBASE_PROJECT_ID=fitai-503ad
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-fbsvc@fitai-503ad.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQC3kwvuUqoOwz9F
ps509LJG0YGKH0arhGQWcfQ2ilRjOsM9T/fTaASHwEE5Belaf4kxH3WeNha+6GT1
l2Ih7C99QrfRmkkPz5/3BnyTSM+hucB9AFCIO6weHuMr4ODeK+MWMKZ6EJi7JbRU
hEPHeo2fxGKMwkFH71TAMtai9uooD9aWW6mskJZmBe5XFKkck5shE3O+dnnp2LSY
P4DaoUge17SguOKRiO3sXbv2SG1WzYs8t/gpPXAKkUHAKd9ptr4EFNOHfyhOWVrn
jSHBMEnpfmCFVxyvHEd31d0Ydo4TQ8qHjCpsobTFSvmIMc1XDECSt6qHN5IySBQ8
5ZKwdHnVAgMBAAECggEAEg3qvvovUnteZi3FIViNjgx91oVD8It5QoHbmF+bdBTr
7cRHJeoVg/pjD8YmkKl5ZzTmXvSH4Se/Ai5sztRJSWL97CXl6KGtZGClcODY1tmL
ndl/JC9T+lQnJot+fjgo3789CGEA4nTNUnHlTpzNE6YEphhl2zSnbJnn5hRaOqfjW
IHMyLDht9hdtpDgGoOrC0p0HfIdyX8NovaVYWS1V0IC+CRWRIPGS5+eT6+QhXeEY
A0scvEj6WHUvvubq7JDfwc9K89XqfWkWeeiEKwSS8PbFsLazj9ytvQwxJ27oXxRP
/o6/gYWQZgoIU6FL0S3a7hgw2W1hpUvIx3Glcbwi4QKBgQDhI2aOhXYnqCIO1dv6
4eoKVxeTYDoOwP14FsONEvYnqZICPVSmTh5y1gabgSFfOMHW8+96nO8bIQUrcayk
ZtK7oJfGFK2aPL42fUKyE0xIjMp9KCKIuupjfYvb4Qtrk6JLvhI4Mau8qrh47sHU
PzgyOukxXPIBXLJV+ptvlnpiUQKBgQDQvRPczKRsnbQQSsMLAwW4iA76Bfxv9QN9
cSMQfrMrgYrxaDunx09mPIJ3M8FjO1vg6VtJH/e44lZSPKtZfscpWCWpz82CvHzx
BU8ZnBt+EvBFzgcSCPUohXZhlhpWRWCsVBTNgCp/ty5/qNfMCM7og5IQpLtdiC2U
ql9j9w/aRQKBgH2QJ9ee+anebLhHb/u5WbVQo3ZveZHW8sayM3gPtjeirCsRl491
DChR07eQylL4Lau7urlwoy5HOUHkkTvTmP5J77vqtnPKIu/y5mq4tpfT5e7tnm0R
ij3YvFLybVMfMKn7pN+wXC7KLD5OMs40QBxLnNkKFHLMBy5KqbwPecwxAoGBAIZ0
JCUnVAn6kw+jeHrRWZABY9Q8otvisHrOs01erz4o1TymbTanNUefVlI97iVjCM2Y
wooZo1FdyUhzd9PPy62f77Kv/apmivwc9VSDr1nIDSiJixhc2L1fKl+1dgV37stR
5YxxL+7QKY1lTotIaS5wAVfjJCUdIG8QRx12+KkZAoGBAN5xVAlfS+H2eYty7IfQ
aI5xCf41nEX0sgXulWrGNJs/cy4E74ivhBeFOc3Lea8uagXfLyUnKo1jlJXYs3+I
kWBqcuk2nb9Rp028TRE9bIxOzTwRWbVnlcFcWUOaM7zLU/049hxkXDIrKFBImIaM
XUbB55OG8mcwIbMf5dlLsQ06
-----END PRIVATE KEY-----"
```

## Steps to Add in Vercel

1. Go to: https://vercel.com/dashboard
2. Select your project
3. Go to Settings → Environment Variables
4. Add each variable one by one:
   - Click "Add New"
   - Paste the name (e.g., FIREBASE_PROJECT_ID)
   - Paste the value
   - Select "Production, Preview, Development" (all environments)
   - Click "Save"

5. After adding all 3 variables, click "Redeploy" at the top

## After Deployment

The referral link and code generation will work automatically.
