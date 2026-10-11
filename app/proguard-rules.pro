# ==========================================
# تنظیمات اصلی و حیاتی پروژه (حفظ شود)
# ==========================================

# Keep Moshi / Retrofit / OkHttp
-keepattributes Signature, InnerClasses, EnclosingMethod, Annotation, *Annotation*
-dontwarn retrofit2.**
-dontwarn okhttp3.**
-dontwarn okio.**

# Keep ML Kit and Firebase
-keep class com.google.mlkit.** { *; }
-keep class com.google.firebase.** { *; }
-keep class com.google.android.gms.** { *; }
-dontwarn com.google.mlkit.**
-dontwarn com.google.firebase.**
-dontwarn com.google.android.gms.**

# Keep Project Data Models for Reflection (Moshi/Room)
-keep class com.aistudio.fitmirror.qwertx.data.** { *; }

# Uncomment this to preserve the line number information for debugging stack traces.
-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to hide the original source file name.
-renamesourcefileattribute SourceFile

# Remove Log statements in release
-assumenosideeffects class android.util.Log {
    public static *** d(...);
    public static *** v(...);
    public static *** i(...);
    public static *** w(...);
    public static *** e(...);
}

# Optimize and Obfuscate more aggressively
-optimizationpasses 5
-allowaccessmodification
-repackageclasses ''
-overloadaggressively

# Fix missing classes for AutoValue/JavaPoet (likely from transitive dependencies)
-dontwarn javax.lang.model.**
-dontwarn com.google.auto.value.**
-dontwarn autovalue.shaded.**


# ==========================================
# ✅ قوانین جدید برای رفع خطای R8 (اضافه شده)
# ==========================================

# جلوگیری از حذف کلاس‌های Ktor (بسیار حیاتی برای Gemini AI)
-keep class io.ktor.** { *; }
-dontwarn io.ktor.**
-keep class kotlinx.coroutines.** { *; }
-dontwarn kotlinx.coroutines.**
-keep class okhttp3.** { *; }
-keep class okio.** { *; }

# Fix for atomicfu
-dontwarn kotlinx.atomicfu.**

# Fix for Ktor internal plugins
-keep class io.ktor.client.plugins.** { *; }
-dontwarn io.ktor.client.plugins.**

# ✅ OpenCV (حیاتی برای اسکنر کارت بانکی)
-keep class org.opencv.** { *; }
-keepclassmembers class org.opencv.** {
    native <methods>;
}
-dontwarn org.opencv.**

# جلوگیری از حذف کلاس‌های Google Play Services و Recaptcha
-keep class com.google.android.gms.recaptcha.** { *; }
-dontwarn com.google.android.gms.recaptcha.**
-keep class com.google.android.gms.common.** { *; }
-dontwarn com.google.android.gms.common.**

# Firebase/Google Common
-dontwarn com.google.errorprone.annotations.**
-dontwarn com.google.j2objc.annotations.**
-dontwarn javax.annotation.**

# Generic Data Models
-keep class com.aistudio.fitmirror.qwertx.data.** { *; }


# حفظ نام کلاس‌ها برای دیباگ راحت‌تر (اختیاری ولی توصیه می‌شود)
-keepnames class * implements java.io.Serializable