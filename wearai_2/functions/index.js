// این فایل رو بذار تو پوشه‌ی functions پروژه‌ی Firebase (جای index.js)
// هر نفر فقط یک کد می‌گیره؛ اگه دوباره بزنه همون کد قبلی رو می‌بینه.

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { randomInt } = require("crypto");

initializeApp();
const db = getFirestore();

// ---- ساخت کد ----
// اگه الان دکمه‌ات کد رو یه جور دیگه می‌سازه، منطقش رو بذار اینجا.
function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // حروف و عددهای شبیه هم (O و 0، I و 1) نیستن
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[randomInt(chars.length)];
  }
  return code;
}

// ---- تابع اصلی: دریافت کد ----
exports.claimCode = onCall(async (request) => {
  // ۱) کاربر لاگین کرده؟
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "اول باید لاگین کنی");
  }

  // ۲) ایمیلش تأیید شده؟ (که کسی با ایمیل الکی کد نگیره)
  const email = request.auth.token.email;
  if (!email || !request.auth.token.email_verified) {
    throw new HttpsError("failed-precondition", "ایمیل تأیید نشده");
  }

  // ۳) «صفحه‌ی» این آدم توی دفترچه (کالکشن claims). اسم صفحه = شناسه‌ی کاربر
  const ref = db.collection("claims").doc(request.auth.uid);

  // ۴) transaction یعنی «چک کن و بنویس» با هم و بدون تداخل.
  // حتی اگه دو بار پشت سر هم یا همزمان بزنه، فقط یک کد ساخته می‌شه.
  return db.runTransaction(async (t) => {
    const snap = await t.get(ref);

    // قبلاً کد گرفته؟ همون رو پس بده
    if (snap.exists) {
      return { code: snap.data().code, alreadyClaimed: true };
    }

    // اولین باره؟ کد جدید بساز و ذخیره کن
    const code = makeCode();
    t.set(ref, {
      code,
      email: email.toLowerCase(),
      createdAt: FieldValue.serverTimestamp(),
    });
    return { code, alreadyClaimed: false };
  });
});
