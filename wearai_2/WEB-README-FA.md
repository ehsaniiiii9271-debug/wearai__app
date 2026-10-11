# WearAI Web (نسخه وب برای کاربران iPhone)

این فایل‌ها را داخل پوشه اصلی پروژه (`wearai_2`) کپی کنید و جایگزین کنید:

- `public/index.html`  ← اپ وب (قبلی به `public/landing.html` منتقل شد)
- `public/manifest.webmanifest`  ← قابلیت Add to Home Screen در آیفون
- `public/webapp/`  ← کد، استایل، آیکون‌ها و تنظیمات Firebase
- `next.config.js`  ← آدرس `/` را به اپ وب وصل می‌کند

## دیپلوی روی همان دامنه ورسل (wearai-app.vercel.app)
```
cd wearai_2
vercel --prod
```

## قبل از دیپلوی، این ۴ مورد را چک کنید
1. Firebase Console > Authentication > Settings > Authorized domains: دامنه `wearai-app.vercel.app` را اضافه کنید.
2. Authentication > Sign-in method: گزینه‌های Email/Password و Google فعال باشند.
3. اگر کلید API اندروید محدود به اپ اندروید است: Project settings > Add app > Web بسازید و apiKey را در `public/webapp/firebase-config.js` بگذارید.
4. در Vercel متغیر `REPLICATE_API_KEY` تنظیم باشد (API تولید عکس از آن استفاده می‌کند). فایل APK اندروید هم باید در مسیری باشد که `public/version.json` نشان می‌دهد.
