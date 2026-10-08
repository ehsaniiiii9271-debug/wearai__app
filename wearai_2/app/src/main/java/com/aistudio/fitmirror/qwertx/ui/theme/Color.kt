package com.aistudio.fitmirror.qwertx.ui.theme

import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color

// ==========================================================
// 🥇 WearAI — Dark Luxury Theme (طلایی لوکس روی پس‌زمینه تیره)
// ==========================================================

// --- پس‌زمینه و سطوح (Dark) ---
val LuxuryBackground = Color(0xFF0D0D0F)
val LuxurySurface = Color(0xFF17171B)
val LuxurySurfaceVariant = Color(0xFF232329)
val LuxuryElevated = Color(0xFF1E1E24)
val LuxuryDarkSurface = Color(0xFF14141A)

// --- لهجه‌ی طلایی (Primary) ---
val GoldPrimary = Color(0xFFD4AF37)
val GoldLight = Color(0xFFE8C766)
val GoldDeep = Color(0xFFB8860B)
val Champagne = Color(0xFFF0E2C0)

// --- متن ---
val TextPrimary = Color(0xFFF5F1E8)   // سفید گرم
val TextSecondary = Color(0xFFB8B3A7)
val TextDisabled = Color(0xFF6B6B70)

// --- رنگ‌های عملکردی (ثابت) ---
val SuccessGreen = Color(0xFF22C55E)
val ErrorRed = Color(0xFFEF5350)
val InfoBlue = Color(0xFF1E88E5)
val TealAccent = Color(0xFF0B8A6E)
val ScannerAccent = Color(0xFF00E676)

// --- سطوح روشن (Light theme) ---
val LightBackground = Color(0xFFFAF8F3)   // سفید گرم
val LightSurface = Color(0xFFFFFFFF)
val LightSurfaceVariant = Color(0xFFF0EDE6)
val LightTextPrimary = Color(0xFF1A1A1E)
val LightTextSecondary = Color(0xFF6B6B70)

// ==========================================================
// 🎨 گرادیان‌های لوکس
// ==========================================================
val GoldGradient = Brush.horizontalGradient(
    colors = listOf(GoldLight, GoldPrimary, GoldDeep)
)
val GoldGradientVertical = Brush.verticalGradient(
    colors = listOf(GoldLight, GoldDeep)
)
val LuxuryCardGradient = Brush.verticalGradient(
    colors = listOf(LuxuryElevated, LuxuryDarkSurface)
)
val GoldBorderGradient = Brush.verticalGradient(
    colors = listOf(GoldPrimary.copy(alpha = 0.6f), GoldPrimary.copy(alpha = 0.15f))
)
val GlassBorderGradient = Brush.verticalGradient(
    colors = listOf(Color.White.copy(alpha = 0.25f), Color.White.copy(alpha = 0.05f))
)

// ==========================================================
// 🔗 نگاشت نام‌های قدیمی → پالت جدید
// (برای حفظ سازگاری ارجاعات موجود در پروژه)
// ==========================================================

// --- تم کهن‌الکتمیک (Cosmic) → طلایی لوکس ---
val DeepSpaceBlue get() = LuxuryBackground
val CosmicPurple get() = LuxurySurface
val NebulaPink get() = GoldPrimary
val StarWhite get() = TextPrimary
val GlassSurface get() = LuxurySurfaceVariant
val BorderHighlight get() = GoldPrimary.copy(alpha = 0.4f)
val ButtonGradientStart get() = GoldLight
val ButtonGradientEnd get() = GoldDeep

// --- تم فشن (Fashion) → طلایی لوکس ---
val FashionPurple get() = GoldPrimary
val FashionPink get() = GoldDeep
val FashionGold get() = GoldPrimary
val FashionGoldLight get() = GoldLight
val FashionBgLight get() = LightBackground
val FashionBgDark get() = LuxuryBackground
val FashionCardBgLight get() = LightSurface
val FashionCardBgDark get() = LuxurySurface
val FashionTextDark get() = LightTextPrimary
val FashionTextLight get() = TextPrimary
val FashionTextGray get() = TextSecondary

// --- Material 3 پیش‌فرض‌ها (نگه داشته شدند تا ارجاعات کتابخانه‌ای سالم بمانند) ---
val Purple80 = Color(0xFFD0BCFF)
val PurpleGrey80 = Color(0xFFCCC2DC)
val Pink80 = Color(0xFFEFB8C8)
val Purple40 = Color(0xFF6650a4)
val PurpleGrey40 = Color(0xFF625b71)
val Pink40 = Color(0xFF7D5260)
