package com.aistudio.fitmirror.qwertx.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// 🥇 دارک: طلایی لوکس روی مشکی عمیق
private val DarkColorScheme = darkColorScheme(
    primary = GoldPrimary,
    onPrimary = Color(0xFF1A1300),          // مشکی گرم روی طلایی (کنتراست بالا)
    primaryContainer = GoldDeep,
    onPrimaryContainer = Champagne,
    secondary = GoldLight,
    onSecondary = Color(0xFF1A1300),
    secondaryContainer = LuxuryElevated,
    onSecondaryContainer = Champagne,
    tertiary = Champagne,
    onTertiary = Color(0xFF1A1300),
    tertiaryContainer = LuxurySurfaceVariant,
    onTertiaryContainer = TextPrimary,
    background = LuxuryBackground,
    onBackground = TextPrimary,
    surface = LuxurySurface,
    onSurface = TextPrimary,
    surfaceVariant = LuxurySurfaceVariant,
    onSurfaceVariant = TextSecondary,
    surfaceTint = GoldPrimary,
    outline = GoldPrimary.copy(alpha = 0.4f),
    outlineVariant = TextDisabled,
    error = ErrorRed,
    onError = Color.White,
    errorContainer = ErrorRed.copy(alpha = 0.15f),
    onErrorContainer = ErrorRed,
    scrim = Color.Black
)

// ☀️ لایت: سفید گرم مینیمال + لهجه‌ی طلایی
private val LightColorScheme = lightColorScheme(
    primary = GoldDeep,
    onPrimary = Color.White,
    primaryContainer = GoldLight.copy(alpha = 0.35f),
    onPrimaryContainer = Color(0xFF3D2E00),
    secondary = GoldPrimary,
    onSecondary = Color(0xFF1A1300),
    secondaryContainer = LightSurfaceVariant,
    onSecondaryContainer = LightTextPrimary,
    tertiary = GoldPrimary,
    onTertiary = Color(0xFF1A1300),
    tertiaryContainer = LightSurfaceVariant,
    onTertiaryContainer = LightTextPrimary,
    background = LightBackground,
    onBackground = LightTextPrimary,
    surface = LightSurface,
    onSurface = LightTextPrimary,
    surfaceVariant = LightSurfaceVariant,
    onSurfaceVariant = LightTextSecondary,
    surfaceTint = GoldPrimary,
    outline = GoldPrimary.copy(alpha = 0.5f),
    outlineVariant = LightTextSecondary,
    error = ErrorRed,
    onError = Color.White,
    errorContainer = ErrorRed.copy(alpha = 0.12f),
    onErrorContainer = ErrorRed,
    scrim = Color.Black
)

@Composable
fun MyApplicationTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    dynamicColor: Boolean = false,
    content: @Composable () -> Unit,
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content
    )
}
