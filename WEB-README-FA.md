# WearAI Web — نسخه وب برای کاربران iPhone و iPad

سایت وب WearAI یک پورتِ ۱:۱ از اپ اندروید است، نه یک لندینگ‌پیج جدا. همان اسکرین‌ها،
همان Firestore و همان APIهای ورسل. کاربر آیفون بدون نصب APK همه‌ی کارهای اپ را انجام می‌دهد.

دامنه: `https://wearai-app.vercel.app`

---

## ساختار فایل‌ها

| فایل | نقش |
|---|---|
| `pages/_document.js` | پوسته‌ی سایت (تگ‌های head، نقاط mount و اسکریپت‌های بوت). `/` یک روت واقعی Next است |
| `pages/index.js` | صفحه‌ی خانه؛ فقط `<title>` را می‌دهد |
| `public/webapp/app.js` | کل اپ وب (روتر + همه‌ی اسکرین‌ها) |
| `public/webapp/app.css` | تم لوکس طلایی، پورت‌شده از `ui/theme/Color.kt` |
| `public/webapp/firebase-config.js` | کلیدهای Firebase وب + ایمیل ادمین + آدرس APK |
| `pages/api/measure.js` | آنالیز سایز با Gemini، سمت سرور (نسخه‌ی وب `GeminiMeasurementService`) |
| `public/version.json` | آخرین نسخه و لینک APK — همان فایلی که `UpdateManager` می‌خواند |

**نکته‌ی مهم درباره‌ی روتینگ:** پوسته از `pages/_document.js` می‌آید، نه از یک فایل
استاتیک `public/index.html`. قبلاً `/` با rewrite به `/index.html` وصل می‌شد؛ این کار
لوکال جواب می‌داد ولی روی ورسل ۴۰۴ می‌داد، چون ورسل وقتی یک روت مالک `/` باشد فایل
استاتیک `index.html` را در آن مسیر سرو نمی‌کند. الان `/` خودش یک صفحه‌ی Next است و
لوکال و ورسل یکسان رفتار می‌کنند. فایل‌های سایت قبلی (`public/landing.html` و
`public/webapp/app.js` نسخه‌ی قبلی) حذف شدند.

**تنظیم ورسل:** Root Directory این پروژه باید روی `wearai_2` باشد. اگر `null` بماند،
ورسل از ریشه‌ی ریپو بیلد می‌کند که `pages/` ندارد و بیلد با
`Couldn't find any pages or app directory` شکست می‌خورد.

## نقشه‌ی اسکرین‌ها (نام‌ها عیناً مطابق NavGraph اندروید)

`onboarding` · `login` · `home` · `ai_try_on` · `tryon_step1` · `tryon_step2` ·
`processing` · `result` · `paywall` · `seller_dashboard` · `scanner` ·
`signature_wall` · `wall` · `settings`

هر اسکرین در `app.js` یک تابع `Views.<route>` است، پس می‌شود آن را کنار فایل Kotlin
هم‌نامش گذاشت و مقایسه کرد.

## دکمه‌ی دانلود اپ اندروید (به انگلیسی)

سه جا، همه با متن انگلیسی:

1. نوار بالای سایت: **Download Android App**
2. کارت پایین صفحه‌ی خانه: **Download the Android App**
3. ردیف داخل Settings: **Download the Android App**

لینک از `/version.json` خوانده می‌شود، پس با هر نسخه‌ی جدید APK خودکار به‌روز می‌شود.

## چیزهایی که با اپ اندروید مشترک است

- همان پروژه‌ی Firebase (`fitai-503ad`) و همان کلکسیون‌ها:
  `sellers/{uid}`، `users/{uid}`، `referral_codes/{code}`، `wall_signatures/{uid}`
- همان اندپوینت‌ها: `/api/generate`، `/api/redeem-code`، `/api/generate-code`،
  `/api/list-codes`، `/api/seller-provision`، `/api/check-payment`، `/api`،
  `/api/buyer-measurements`، `/api/match-customers`، `/api/send-campaign`، و لینک عمومی `/r?pk=`
- منطق پرداخت: `PaymentViewModel` (ساخت سفارش + پولینگ هر ۵ ثانیه + مسیر ادمین)
- کد معرف: یک کد برای هر ایمیل، مصرف اتمیک کردیت سمت سرور
- واترمارک: `WearAI` + `@page_id` پایین‌راست عکس نتیجه
- سهمیه‌ی رایگان: `freeUsesRemaining` و تست رایگان فروشنده (۳ بار)

## تفاوت‌های عمدی (چون پلتفرم فرق دارد)

- **دوربین اسکنر**: اگر `getUserMedia` در دسترس نبود، دکمه‌ی شاتر با
  `input[capture=environment]` دوربین گوشی را باز می‌کند. روی iOS همین مسیر مطمئن است.
- **تاریخچه‌ی لوکال**: اپ اندروید از Room استفاده می‌کند، وب از IndexedDB.
- **اشتراک‌گذاری**: `navigator.share` و در نبودش دانلود مستقیم.
- **زبان**: رابط کاربری انگلیسی است، دقیقاً مثل خود اپ (اپ اندروید هم فارسی ندارد).
- صفحه‌ی تأیید شماره‌ی موبایل (`SignUpScreen`/`VerifyScreen`) در NavGraph اندروید
  قابل دسترسی نیست (`signup` مستقیم به `EmailLoginScreen` می‌رود)، پس در وب هم
  همان مسیرِ قابل دسترسی پیاده شده است.

---

## قبل از دیپلوی، این ۴ مورد را چک کنید

1. Firebase Console → Authentication → Settings → Authorized domains: دامنه‌ی
   `wearai-app.vercel.app` اضافه باشد.
2. Authentication → Sign-in method: Email/Password و Google فعال باشند.
3. اگر apiKey اندروید محدود به پکیج است، یک اپ Web بسازید و `apiKey` را در
   `public/webapp/firebase-config.js` بگذارید.
4. متغیرهای محیطی ورسل: `REPLICATE_API_KEY` (تولید عکس) و `GEMINI_API_KEY`
   (آنالیز سایز). فایل APK هم باید در همان مسیری باشد که `public/version.json` می‌گوید.

## دیپلوی

```
cd wearai_2
vercel --prod
```

## تست محلی

```
npx next build && npx next start -p 3213
```

سپس در مرورگر `http://localhost:3213` را باز کنید.
